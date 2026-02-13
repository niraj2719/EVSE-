
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ChargePointStatus, CCSState, OcppMessage, ChargingSession, InternalDiagnostics, ChargingProfile } from './types';
import { ICONS, DEFAULT_CONFIG as CFG } from './constants';
import { ocppEngine } from './services/ocppEngine';
import CCS2Connector from './components/CCS2Connector';
import Logger from './components/Logger';
import RMSPanel from './components/RMSPanel';

const PRICE_PER_KWH = 22.50;
const MAX_STATION_CAPACITY = 240; // Upgraded to 240kW

const App: React.FC = () => {
  const [cpStatus, setCpStatus] = useState<ChargePointStatus>(ChargePointStatus.Unavailable);
  const [ccsState, setCcsState] = useState<CCSState>(CCSState.Unmated);
  const [messages, setMessages] = useState<OcppMessage[]>([]);
  const [session, setSession] = useState<ChargingSession>({ 
    energyUsed: 0, powerKw: 0, soc: 15, cost: 0, startSoc: 15,
    demandVoltage: 0, demandCurrent: 0, supplyVoltage: 0, supplyCurrent: 0, 
    powerLimitKw: MAX_STATION_CAPACITY, activeProfiles: [],
    pwmDutyCycle: 0, cpVoltage: 12
  });
  const [showSummary, setShowSummary] = useState(false);
  const [booted, setBooted] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  
  const telemetryInterval = useRef<number | null>(null);

  // Manual injection of PLC logs for SLAC pairing
  const injectPlcLog = (direction: 'IN' | 'OUT', action: string, payload: any) => {
    const msg: OcppMessage = {
      id: `PLC-${Math.random().toString(36).substring(7).toUpperCase()}`,
      timestamp: Date.now(),
      direction,
      type: 'PLC',
      action,
      payload
    };
    // Logs via engine to ensure unified history
    ocppEngine.logExternal(msg);
  };

  /**
   * Stacking Logic: The profile with the highest stackLevel dictates the limit.
   */
  const calculateEffectiveLimit = useCallback((profiles: ChargingProfile[]) => {
    if (profiles.length === 0) return MAX_STATION_CAPACITY;
    const sorted = [...profiles].sort((a, b) => b.stackLevel - a.stackLevel);
    return sorted[0].limit;
  }, []);

  const handleInboundOcpp = useCallback(async (action: string, payload: any) => {
    switch (action) {
      case 'SetChargingProfile':
        if (payload.csChargingProfiles) {
          const profile = payload.csChargingProfiles;
          const newProfile: ChargingProfile = {
            chargingProfileId: profile.chargingProfileId || Math.floor(Math.random() * 1000),
            stackLevel: profile.stackLevel ?? 0,
            limit: profile.chargingSchedule.limit,
            purpose: profile.chargingProfilePurpose
          };
          
          setSession(prev => {
            const filtered = prev.activeProfiles.filter(p => 
              p.stackLevel !== newProfile.stackLevel && 
              p.chargingProfileId !== newProfile.chargingProfileId
            );
            const nextProfiles = [...filtered, newProfile];
            const newLimit = calculateEffectiveLimit(nextProfiles);
            return { 
              ...prev, 
              activeProfiles: nextProfiles, 
              powerLimitKw: newLimit
            };
          });
          return { status: 'Accepted' };
        }
        return { status: 'Rejected' };
      
      case 'ClearChargingProfile':
        setSession(prev => {
          const nextProfiles = payload.stackLevel !== undefined 
            ? prev.activeProfiles.filter(p => p.stackLevel !== payload.stackLevel)
            : [];
          return { 
            ...prev, 
            activeProfiles: nextProfiles, 
            powerLimitKw: calculateEffectiveLimit(nextProfiles) 
          };
        });
        return { status: 'Accepted' };

      case 'RemoteStartTransaction':
        if (ccsState === CCSState.CableCheck || ccsState === CCSState.Initialize) {
          handleAuthorize();
          return { status: 'Accepted' };
        }
        return { status: 'Rejected' };

      case 'RemoteStopTransaction':
        stopCharging('Remote');
        return { status: 'Accepted' };

      case 'Reset':
        setTimeout(() => window.location.reload(), 1000);
        return { status: 'Accepted' };

      default: return { status: 'Accepted' };
    }
  }, [ccsState, calculateEffectiveLimit]);

  useEffect(() => {
    ocppEngine.setUpdateCallback(setMessages);
    ocppEngine.setInboundHandler(handleInboundOcpp);
  }, [handleInboundOcpp]);

  const notifyStatus = async (status: ChargePointStatus) => {
    await ocppEngine.sendCall('StatusNotification', { connectorId: 1, errorCode: 'NoError', status });
  };

  const handleBoot = async () => {
    setCpStatus(ChargePointStatus.Available);
    await ocppEngine.sendCall('BootNotification', CFG);
    setBooted(true);
    await notifyStatus(ChargePointStatus.Available);
  };

  const runCCSSequence = async () => {
    // Stage B1: Mated (9V)
    setSession(p => ({ ...p, cpVoltage: 9, pwmDutyCycle: 0 }));
    setCcsState(CCSState.Mated);
    await new Promise(r => setTimeout(r, 800));

    // SLAC Pairing Logic - Physical Layer Handshake (EV -> EVSE)
    injectPlcLog('IN', 'CM_SLAC_PARM.REQ', { runID: '0x3F2E', domainName: 'voltflow.plc', applicationType: 0x00 });
    await new Promise(r => setTimeout(r, 400));
    // Response (EVSE -> EV)
    injectPlcLog('OUT', 'CM_SLAC_PARM.CNF', { M_Sound_Count: 10, timeout: 500, responseCode: 'Success', forwardMAC: '00:EV:SE:WF:75:01' });
    await new Promise(r => setTimeout(r, 600));
    
    // Attenuation characterization (EV -> EVSE)
    injectPlcLog('IN', 'CM_ATTEN_CHAR.IND', { sourceMAC: '00:EV:VE:HC:LE:01', avgAttenuation: '12dB', samples: 10 });
    await new Promise(r => setTimeout(r, 400));
    injectPlcLog('OUT', 'CM_ATTEN_CHAR.RSP', { responseCode: 'Accepted', status: 'Success' });
    await new Promise(r => setTimeout(r, 500));
    
    // Match request (EV -> EVSE)
    injectPlcLog('IN', 'CM_SLAC_MATCH.REQ', { EV_MAC: '00:EV:VE:HC:LE:01', runID: '0x3F2E', assetID: 'VF-750-MATCH' });
    await new Promise(r => setTimeout(r, 400));
    injectPlcLog('OUT', 'CM_SLAC_MATCH.CNF', { NMK: '0x4A..F2', EVSE_MAC: '00:EV:SE:WF:75:01', responseCode: 'Matched' });
    
    // Stage B2: Initialize (9V + 5% PWM)
    setSession(p => ({ ...p, pwmDutyCycle: 5 }));
    setCcsState(CCSState.Initialize);
    setCpStatus(ChargePointStatus.Preparing);
    await notifyStatus(ChargePointStatus.Preparing);
    await new Promise(r => setTimeout(r, 1000));
    
    setCcsState(CCSState.CableCheck);
  };

  const handleAuthorize = async () => {
    if (ccsState !== CCSState.CableCheck || authorized) return;
    const res = await ocppEngine.sendCall('Authorize', { idTag: 'RFID_USR_8822' });
    if (res.idTagInfo.status === 'Accepted') {
      setAuthorized(true);
      proceedToPrecharge();
    }
  };

  const proceedToPrecharge = async () => {
    // V2G SECC Discovery (Physical Layer Discovery)
    injectPlcLog('IN', 'SECC_Discovery.REQ', { security: 'TLS', transport: 'TCP' });
    await new Promise(r => setTimeout(r, 300));
    injectPlcLog('OUT', 'SECC_Discovery.RES', { ipAddress: '192.168.1.10', port: 8080, security: 'TLS' });
    await new Promise(r => setTimeout(r, 400));

    // Digital Handshake (ISO 15118)
    injectPlcLog('IN', 'SupportedAppProtocol.REQ', { protocols: ['ISO-15118-2', 'ISO-15118-20', 'DIN-70121'] });
    await new Promise(r => setTimeout(r, 300));
    injectPlcLog('OUT', 'SupportedAppProtocol.RES', { protocol: 'ISO-15118-2', responseCode: 'OK_SuccessfulNegotiation' });

    setCcsState(CCSState.Precharge);
    setSession(p => ({ ...p, supplyVoltage: 380, demandVoltage: 400, demandCurrent: 1.5, cpVoltage: 9 }));
    await new Promise(r => setTimeout(r, 2000));
    
    const res = await ocppEngine.sendCall('StartTransaction', {
      connectorId: 1, idTag: 'RFID_USR_8822', meterStart: Math.floor(session.energyUsed), timestamp: new Date().toISOString()
    });

    if (res.idTagInfo.status === 'Accepted') {
      // Stage C2: Power Delivery (6V)
      setSession(p => ({ ...p, transactionId: res.transactionId, cpVoltage: 6 }));
      setCcsState(CCSState.PowerDelivery);
      setCpStatus(ChargePointStatus.Charging);
      await notifyStatus(ChargePointStatus.Charging);
    }
  };

  const togglePlug = () => {
    if (!booted) return;
    if (ccsState === CCSState.Unmated) {
      setShowSummary(false);
      setAuthorized(false);
      setSession(prev => ({ ...prev, cost: 0, energyUsed: 0, cpVoltage: 12, soc: 15, powerKw: 0 }));
      runCCSSequence();
    } else {
      stopCharging('Local');
    }
  };

  const stopCharging = async (reason: string) => {
    if (cpStatus !== ChargePointStatus.Charging) {
      setCcsState(CCSState.Unmated);
      setSession(p => ({ ...p, cpVoltage: 12, pwmDutyCycle: 0, supplyVoltage: 0, supplyCurrent: 0 }));
      setCpStatus(ChargePointStatus.Available);
      setAuthorized(false);
      return;
    }
    setCcsState(CCSState.PowerDown);
    setSession(p => ({ ...p, demandCurrent: 0, powerKw: 0, cpVoltage: 9 }));
    await ocppEngine.sendCall('StopTransaction', {
      transactionId: session.transactionId,
      meterStop: Math.floor(session.energyUsed),
      timestamp: new Date().toISOString(),
      reason: reason
    });
    await new Promise(r => setTimeout(r, 1000));
    setCcsState(CCSState.WeldingCheck);
    setSession(p => ({ ...p, cpVoltage: 9 }));
    await new Promise(r => setTimeout(r, 1000));
    setCpStatus(ChargePointStatus.Finishing);
    await notifyStatus(ChargePointStatus.Finishing);
    setShowSummary(true);
    setTimeout(() => {
      setCcsState(CCSState.Unmated);
      setSession(p => ({ ...p, cpVoltage: 12, pwmDutyCycle: 0 }));
      setCpStatus(ChargePointStatus.Available);
      setAuthorized(false);
    }, 2000);
  };

  useEffect(() => {
    if (cpStatus === ChargePointStatus.Charging) {
      telemetryInterval.current = window.setInterval(() => {
        setSession(prev => {
          const maxDemand = prev.soc < 80 ? MAX_STATION_CAPACITY : (MAX_STATION_CAPACITY * (1 - (prev.soc - 80) / 20));
          const supplyKw = Math.min(maxDemand, prev.powerLimitKw);
          const energyIncrementWh = (supplyKw * 1000) / 3600; 
          const newEnergy = prev.energyUsed + energyIncrementWh;
          const newSoc = Math.min(100, prev.soc + (supplyKw / 1000) );
          
          if (newSoc >= 100) stopCharging('EVDisconnected');
          
          const currentVoltage = 600 + (newSoc * 2); 
          
          return { 
            ...prev, 
            energyUsed: newEnergy, 
            soc: newSoc, 
            powerKw: supplyKw,
            supplyVoltage: currentVoltage, 
            supplyCurrent: (supplyKw * 1000) / currentVoltage,
            demandVoltage: currentVoltage + 5, 
            demandCurrent: (maxDemand * 1000) / (currentVoltage + 5),
            cost: (newEnergy / 1000) * PRICE_PER_KWH
          };
        });
      }, 1000);
    } else {
      if (telemetryInterval.current) clearInterval(telemetryInterval.current);
    }
    return () => { if (telemetryInterval.current) clearInterval(telemetryInterval.current); };
  }, [cpStatus]);

  const winningProfileId = session.activeProfiles.length > 0 
    ? [...session.activeProfiles].sort((a, b) => b.stackLevel - a.stackLevel)[0].chargingProfileId 
    : null;

  return (
    <div className="min-h-screen w-full bg-slate-950 text-slate-100 flex flex-col font-sans relative overflow-y-auto pb-20">
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-5%] w-[40%] h-[40%] bg-blue-600/10 rounded-full blur-[120px]"></div>
        <div className="absolute bottom-[-10%] right-[-5%] w-[40%] h-[40%] bg-emerald-600/10 rounded-full blur-[120px]"></div>
      </div>

      {showSummary && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-[3rem] p-10 max-w-lg w-full shadow-2xl">
            <div className="flex flex-col items-center text-center">
              <div className="bg-emerald-500/20 p-4 rounded-full mb-6"><ICONS.Shield className="w-12 h-12 text-emerald-400" /></div>
              <h2 className="text-3xl font-black mb-8 uppercase tracking-tighter text-white">Session Result</h2>
              <div className="grid grid-cols-2 gap-4 w-full mb-8">
                <div className="bg-black/40 p-4 rounded-2xl border border-slate-800">
                   <p className="text-[10px] text-slate-500 uppercase mb-1">Energy Transfer</p>
                   <p className="text-xl font-black">{(session.energyUsed/1000).toFixed(2)} kWh</p>
                </div>
                <div className="bg-black/40 p-4 rounded-2xl border border-slate-800">
                   <p className="text-[10px] text-slate-500 uppercase mb-1">Cost (GST Incl.)</p>
                   <p className="text-xl font-black text-emerald-400">₹{session.cost.toFixed(2)}</p>
                </div>
              </div>
              <button onClick={() => setShowSummary(false)} className="w-full py-4 bg-blue-600 rounded-2xl font-black uppercase text-xs tracking-widest hover:bg-blue-500 shadow-2xl shadow-blue-500/20">Acknowledge</button>
            </div>
          </div>
        </div>
      )}

      <div className="relative z-10 p-4 lg:p-8 flex flex-col gap-8 max-w-[1920px] mx-auto w-full">
        <header className="flex flex-col md:flex-row justify-between items-center gap-6 bg-slate-900/60 backdrop-blur-3xl p-6 lg:p-8 rounded-[3rem] border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-6">
            <div className="bg-gradient-to-tr from-blue-700 to-blue-500 p-4 rounded-3xl shadow-2xl shadow-blue-500/20"><ICONS.Zap className="w-10 h-10 text-white" /></div>
            <div>
              <h1 className="text-4xl font-black tracking-tighter text-white">VOLTFLOW <span className="text-blue-500 font-light">PRO 240</span></h1>
              <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.4em] mt-1">High-Power CCS-2 DC • OCPP 1.6 Environment</p>
            </div>
          </div>
          <div className="flex items-center gap-8 bg-black/40 px-8 py-5 rounded-[2.5rem] border border-slate-800/50">
             <div className="text-right">
                <p className="text-[10px] text-slate-600 font-black uppercase tracking-widest mb-1">System Stage: {ccsState.split(' ')[0]}</p>
                <div className="flex items-center justify-end gap-3">
                  <div className={`w-3 h-3 rounded-full ${booted ? 'bg-emerald-500 shadow-[0_0_15px_#10b981]' : 'bg-slate-700'}`}></div>
                  <span className="text-xl font-black uppercase tracking-tight">{cpStatus}</span>
                </div>
             </div>
             {!booted && <button onClick={handleBoot} className="bg-blue-600 hover:bg-blue-500 px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all shadow-2xl">Power On Station</button>}
          </div>
        </header>

        <main className="grid grid-cols-1 xl:grid-cols-12 gap-8">
          <div className="xl:col-span-4 flex flex-col gap-8">
            <section className="bg-slate-900/80 p-10 rounded-[3.5rem] border border-slate-800 shadow-2xl flex flex-col items-center">
              <div className="w-full flex justify-between items-center mb-10 px-2">
                <h3 className="text-slate-500 uppercase text-[10px] font-black tracking-[0.5em]">CCS Physical Port</h3>
                <span className={`text-[10px] font-black px-5 py-2 rounded-full border transition-all ${ccsState === CCSState.CableCheck && !authorized ? 'bg-amber-500/20 text-amber-400 border-amber-500/30 animate-pulse' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>
                  {ccsState === CCSState.CableCheck && !authorized ? 'RFID SWIPE REQUIRED' : 'READY TO CHARGE'}
                </span>
              </div>
              <CCS2Connector state={ccsState} />
              <div className="mt-10 flex flex-col gap-4 w-full">
                <button onClick={togglePlug} disabled={!booted} className={`w-full py-6 rounded-[2rem] font-black text-xs uppercase tracking-[0.2em] transition-all border-2 ${ccsState !== CCSState.Unmated ? 'bg-red-500/10 border-red-500/30 text-red-500' : 'bg-blue-600 border-blue-500 text-white shadow-2xl'} disabled:opacity-20`}>
                  {ccsState !== CCSState.Unmated ? 'Force Eject' : 'Connect High Power EV'}
                </button>
                
                <div className="grid grid-cols-2 gap-4">
                  <button 
                    onClick={handleAuthorize} 
                    disabled={ccsState !== CCSState.CableCheck || authorized}
                    className={`py-5 rounded-2xl font-black text-[11px] uppercase tracking-widest border-2 transition-all ${
                      ccsState === CCSState.CableCheck && !authorized 
                        ? 'bg-amber-600 border-amber-500 text-white animate-pulse shadow-2xl shadow-amber-500/20' 
                        : 'bg-slate-800/50 border-slate-700 text-slate-500'
                    }`}
                  >
                    Authorize RFID
                  </button>
                  <div className="bg-black/40 px-5 flex flex-col justify-center rounded-2xl border border-slate-800">
                    <p className="text-[8px] text-slate-600 font-black uppercase mb-1 text-center">Auth Result</p>
                    <p className={`text-[10px] font-black uppercase text-center ${authorized ? 'text-emerald-400' : 'text-slate-500'}`}>{authorized ? 'Accepted' : 'Waiting'}</p>
                  </div>
                </div>

                <div className="bg-black/40 p-6 rounded-3xl border border-slate-800 grid grid-cols-2 gap-6 mt-2">
                  <div>
                    <p className="text-[9px] text-slate-600 font-black uppercase mb-2 tracking-widest">Pilot Signal</p>
                    <p className="text-2xl font-black tabular-nums">{session.pwmDutyCycle}% <span className="text-xs text-slate-500">PWM</span></p>
                  </div>
                  <div>
                    <p className="text-[9px] text-slate-600 font-black uppercase mb-2 tracking-widest">Pilot Level</p>
                    <p className="text-2xl font-black tabular-nums">{session.cpVoltage}V <span className="text-xs text-slate-500">DC</span></p>
                  </div>
                </div>
              </div>
            </section>

            {/* Vehicle Display (SOC & Energy Transfer) */}
            <section className="bg-slate-900/80 p-8 rounded-[3.5rem] border border-slate-800 shadow-2xl overflow-hidden relative">
               <div className="absolute top-0 right-0 p-6 opacity-20"><ICONS.Battery className="w-16 h-16 text-blue-400" /></div>
               <h3 className="text-[11px] text-slate-500 font-black uppercase tracking-widest mb-6">Vehicle Energy Reservoir</h3>
               
               <div className="flex flex-col items-center mb-8">
                  <div className="relative w-48 h-48 flex items-center justify-center">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle cx="96" cy="96" r="85" stroke="currentColor" strokeWidth="16" fill="transparent" className="text-slate-800" />
                      <circle cx="96" cy="96" r="85" stroke="currentColor" strokeWidth="16" fill="transparent" 
                        strokeDasharray={534} 
                        strokeDashoffset={534 - (534 * session.soc) / 100} 
                        className="text-blue-500 transition-all duration-1000 ease-out shadow-[0_0_25px_rgba(59,130,246,0.6)]" 
                        strokeLinecap="round"
                      />
                    </svg>
                    <div className="absolute flex flex-col items-center">
                       <span className="text-5xl font-black tabular-nums tracking-tighter">{Math.floor(session.soc)}%</span>
                       <span className="text-[10px] text-slate-500 font-black uppercase tracking-widest">SOC Level</span>
                       {session.powerKw > 0 && <span className="text-[9px] text-emerald-400 font-black mt-2 animate-pulse uppercase">Charging...</span>}
                    </div>
                  </div>
               </div>

               <div className="space-y-4">
                  <div className="bg-black/40 p-5 rounded-2xl border border-slate-800/80">
                     <div className="flex justify-between items-center mb-4">
                        <span className="text-[10px] text-slate-500 font-black uppercase">Live Energy Flow</span>
                        <span className="text-lg font-black text-blue-400 tabular-nums">{session.powerKw.toFixed(1)} kW</span>
                     </div>
                     <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div className={`h-full bg-blue-500 transition-all duration-500 ${session.powerKw > 0 ? 'animate-pulse' : ''}`} style={{ width: `${(session.powerKw / MAX_STATION_CAPACITY) * 100}%` }}></div>
                     </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-black/30 p-4 rounded-xl border border-slate-800">
                       <p className="text-[8px] text-slate-600 font-black uppercase mb-1">Energy Recv</p>
                       <p className="text-xs font-black">{(session.energyUsed/1000).toFixed(3)} kWh</p>
                    </div>
                    <div className="bg-black/30 p-4 rounded-xl border border-slate-800">
                       <p className="text-[8px] text-slate-600 font-black uppercase mb-1">Total Bill</p>
                       <p className="text-xs font-black text-emerald-400">₹{session.cost.toFixed(2)}</p>
                    </div>
                  </div>
               </div>
            </section>
          </div>

          <div className="xl:col-span-8 flex flex-col gap-8">
             <section className="bg-slate-900/80 p-8 rounded-[3rem] border border-slate-800 shadow-2xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                  <h3 className="text-[12px] text-slate-400 font-black uppercase tracking-[0.5em]">Live 240kW DC Bus Telemetry</h3>
                  <div className="flex gap-6">
                    <div className="flex items-center gap-2">
                       <div className={`w-3 h-3 rounded-full ${session.powerKw > 0 ? 'bg-blue-500 animate-pulse' : 'bg-slate-700'}`}></div>
                       <span className="text-[10px] text-slate-500 uppercase font-black">System Load: {((session.powerKw / MAX_STATION_CAPACITY) * 100).toFixed(1)}%</span>
                    </div>
                    <div className="flex items-center gap-2"><div className="w-3 h-3 bg-amber-500 rounded-full"></div><span className="text-[10px] text-slate-500 uppercase font-black">Target</span></div>
                    <div className="flex items-center gap-2"><div className="w-3 h-3 bg-blue-500 rounded-full"></div><span className="text-[10px] text-slate-500 uppercase font-black">Supply</span></div>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                   <div className="bg-black/40 p-6 rounded-3xl border border-slate-800/80 flex items-center justify-around">
                      <div className="text-center"><p className="text-[10px] text-slate-600 uppercase font-black mb-2 tracking-widest">Bus Voltage (Target)</p><p className="text-4xl font-black text-amber-500 tabular-nums">{session.demandVoltage.toFixed(0)}<span className="text-sm ml-1 opacity-60">V</span></p></div>
                      <div className="h-12 w-px bg-slate-800"></div>
                      <div className="text-center"><p className="text-[10px] text-slate-600 uppercase font-black mb-2 tracking-widest">Bus Voltage (Actual)</p><p className="text-4xl font-black text-blue-500 tabular-nums">{session.supplyVoltage.toFixed(0)}<span className="text-sm ml-1 opacity-60">V</span></p></div>
                   </div>
                   <div className="bg-black/40 p-6 rounded-3xl border border-slate-800/80 flex items-center justify-around">
                      <div className="text-center"><p className="text-[10px] text-slate-600 uppercase font-black mb-2 tracking-widest">Bus Current (Target)</p><p className="text-4xl font-black text-amber-500 tabular-nums">{session.demandCurrent.toFixed(1)}<span className="text-sm ml-1 opacity-60">A</span></p></div>
                      <div className="h-12 w-px bg-slate-800"></div>
                      <div className="text-center"><p className="text-[10px] text-slate-600 uppercase font-black mb-2 tracking-widest">Bus Current (Actual)</p><p className="text-4xl font-black text-blue-500 tabular-nums">{session.supplyCurrent.toFixed(1)}<span className="text-sm ml-1 opacity-60">A</span></p></div>
                   </div>
                </div>

                <div className="mt-8 pt-8 border-t border-slate-800">
                   <div className="flex justify-between items-center mb-4">
                      <span className="text-[10px] text-slate-500 font-black uppercase tracking-widest">OCPP 1.6-J Smart Charging Engine (Stacking Active)</span>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] text-blue-400 font-black uppercase">Active Station Limit: {session.powerLimitKw} kW</span>
                        {session.powerLimitKw < MAX_STATION_CAPACITY && <span className="text-[8px] bg-amber-500/20 text-amber-500 px-2 py-0.5 rounded font-black uppercase animate-pulse">Capped</span>}
                      </div>
                   </div>
                   <div className="flex flex-wrap gap-2 min-h-[40px]">
                    {session.activeProfiles.length > 0 ? session.activeProfiles.map(p => (
                      <div 
                        key={p.chargingProfileId} 
                        className={`px-3 py-2 rounded-xl border flex items-center gap-3 transition-all ${
                          p.chargingProfileId === winningProfileId 
                          ? 'bg-blue-600/20 border-blue-500 text-blue-100 shadow-[0_0_15px_rgba(59,130,246,0.2)]' 
                          : 'bg-black/40 border-slate-800 text-slate-500 grayscale opacity-50'
                        }`}
                      >
                        <div className={`w-2 h-2 rounded-full ${p.chargingProfileId === winningProfileId ? 'bg-blue-400 animate-pulse' : 'bg-slate-700'}`}></div>
                        <span className="text-[9px] font-black uppercase">Lv {p.stackLevel}: {p.limit}kW</span>
                        {p.chargingProfileId === winningProfileId && <span className="text-[7px] bg-blue-500 px-1.5 py-0.5 rounded text-white font-black">ACTIVE OVERRIDE</span>}
                      </div>
                    )) : <span className="text-[9px] text-slate-700 font-black uppercase tracking-widest italic">Default 240kW Capacity Available (No Smart Constraints)</span>}
                   </div>
                </div>
             </section>

             <div className="flex flex-col md:flex-row gap-8">
                <div className="flex-1 h-[550px]">
                   <RMSPanel diagnostics={{ temperature: 32, fanSpeed: 40, cpuUsage: 12, memoryUsage: 45, lastHeartbeat: Date.now(), configuration: {} }} onCommand={(a, p) => ocppEngine.receiveCallFromCsms(a, p)} charging={cpStatus === ChargePointStatus.Charging} />
                </div>
                <div className="flex-1 h-[550px]">
                   <Logger messages={messages} />
                </div>
             </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default App;
