
import React, { useState } from 'react';
import { ICONS } from '../constants';
import { InternalDiagnostics } from '../types';

interface RMSPanelProps {
  diagnostics: InternalDiagnostics;
  onCommand: (action: string, payload: any) => void;
  charging: boolean;
}

const RMSPanel: React.FC<RMSPanelProps> = ({ 
  diagnostics, 
  onCommand,
  charging
}) => {
  const [activeTab, setActiveTab] = useState<'diagnostics' | 'config' | 'management' | 'smart'>('management');
  const [selectedStack, setSelectedStack] = useState<number>(0); // 0=Low, 1=Med, 2=High

  const CommandBtn = ({ action, label, payload = {}, disabled = false, variant = 'default' }: any) => (
    <button 
      onClick={() => onCommand(action, payload)}
      disabled={disabled}
      className={`px-3 py-2.5 rounded-xl text-[9px] font-black uppercase transition-all tracking-widest border-2 ${
        variant === 'danger' ? 'bg-red-900/10 border-red-800/40 text-red-400 hover:bg-red-800/20' :
        variant === 'warning' ? 'bg-amber-900/10 border-amber-800/40 text-amber-500 hover:bg-amber-800/20' :
        variant === 'success' ? 'bg-emerald-900/10 border-emerald-800/40 text-emerald-400 hover:bg-emerald-800/20' :
        'bg-slate-800/50 border-slate-700 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
      } disabled:opacity-20 disabled:cursor-not-allowed active:scale-95`}
    >
      {label || action}
    </button>
  );

  const STACK_LEVELS = [
    { value: 0, label: 'Low (0)', color: 'bg-blue-500', desc: 'Base Utility' },
    { value: 1, label: 'Med (1)', color: 'bg-amber-500', desc: 'Load Balancing' },
    { value: 2, label: 'High (2)', color: 'bg-red-500', desc: 'Priority Override' }
  ];

  return (
    <div className="bg-slate-900/90 backdrop-blur-md rounded-[2.5rem] border border-slate-800 flex flex-col h-full shadow-2xl overflow-hidden ring-1 ring-white/5">
      <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
        <div className="flex items-center gap-3">
          <div className="bg-blue-500/20 p-2 rounded-lg"><ICONS.Activity className="text-blue-400 w-4 h-4" /></div>
          <h3 className="text-[11px] font-black text-slate-100 uppercase tracking-[0.2em]">Remote Control Hub</h3>
        </div>
        <div className="flex bg-black/40 p-1 rounded-xl border border-slate-800">
          {['management', 'config', 'smart'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${
                activeTab === tab ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {tab === 'smart' ? 'Smart Charging' : tab}
            </button>
          ))}
        </div>
      </div>

      <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
        {activeTab === 'management' && (
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 flex items-center gap-2 mb-2">
              <div className="h-px flex-1 bg-slate-800"></div>
              <span className="text-[8px] text-slate-600 font-black uppercase tracking-widest">Remote Commands</span>
              <div className="h-px flex-1 bg-slate-800"></div>
            </div>
            <CommandBtn action="RemoteStartTransaction" label="Remote Start" payload={{ idTag: 'RMS_ADMIN', connectorId: 1 }} disabled={charging} variant="warning" />
            <CommandBtn action="RemoteStopTransaction" label="Remote Stop" payload={{ transactionId: 1 }} disabled={!charging} variant="danger" />
            <CommandBtn action="UnlockConnector" label="Unlock Port" payload={{ connectorId: 1 }} />
            <CommandBtn action="Reset" label="Hard Reboot" payload={{ type: 'Hard' }} variant="danger" />
          </div>
        )}

        {activeTab === 'config' && (
          <div className="grid grid-cols-2 gap-3">
             <div className="col-span-2 text-[9px] text-slate-500 font-black uppercase mb-2 tracking-widest text-center">Config Service</div>
             <CommandBtn action="GetConfiguration" label="Refresh Keys" />
             <CommandBtn action="ChangeConfiguration" label="Pulse: 30s" payload={{ key: 'HeartbeatInterval', value: '30' }} />
             <CommandBtn action="ChangeAvailability" label="Set Available" payload={{ connectorId: 1, type: 'Operative' }} variant="success" />
             <CommandBtn action="ChangeAvailability" label="Set OutOfOrder" payload={{ connectorId: 1, type: 'Inoperative' }} variant="danger" />
          </div>
        )}

        {activeTab === 'smart' && (
          <div className="flex flex-col gap-6">
             <div className="bg-black/40 p-5 rounded-3xl border border-slate-800">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-[9px] text-slate-500 font-black uppercase tracking-widest">Stacking Priority</span>
                  <span className={`px-2 py-0.5 rounded text-[8px] font-black text-white uppercase ${STACK_LEVELS[selectedStack].color}`}>
                    Stack {selectedStack}
                  </span>
                </div>
                
                <div className="grid grid-cols-3 gap-2">
                  {STACK_LEVELS.map(lvl => (
                    <button
                      key={lvl.value}
                      onClick={() => setSelectedStack(lvl.value)}
                      className={`flex flex-col items-center p-3 rounded-2xl border-2 transition-all ${
                        selectedStack === lvl.value 
                          ? `bg-slate-800 border-blue-500 shadow-xl` 
                          : 'bg-transparent border-slate-800 hover:border-slate-700 grayscale opacity-40'
                      }`}
                    >
                      <span className="text-[10px] font-black mb-1">{lvl.label}</span>
                      <span className="text-[7px] text-slate-500 uppercase text-center leading-none">{lvl.desc}</span>
                    </button>
                  ))}
                </div>
             </div>

             <div className="space-y-4">
               <div className="flex items-center gap-2">
                 <div className="h-px flex-1 bg-slate-800"></div>
                 <span className="text-[9px] text-slate-500 font-black uppercase tracking-widest">Deploy Power Limit</span>
                 <div className="h-px flex-1 bg-slate-800"></div>
               </div>
               
               <div className="grid grid-cols-2 gap-3">
                 <CommandBtn 
                  action="SetChargingProfile" 
                  label={`Limit 60kW`} 
                  payload={{ 
                    connectorId: 1, 
                    csChargingProfiles: { 
                      chargingProfileId: Math.floor(Math.random()*1000), 
                      stackLevel: selectedStack, 
                      chargingProfilePurpose: 'TxDefaultProfile',
                      chargingSchedule: { limit: 60 } 
                    } 
                  }} 
                  variant="warning"
                 />
                 <CommandBtn 
                  action="SetChargingProfile" 
                  label={`Limit 120kW`} 
                  payload={{ 
                    connectorId: 1, 
                    csChargingProfiles: { 
                      chargingProfileId: Math.floor(Math.random()*1000), 
                      stackLevel: selectedStack, 
                      chargingProfilePurpose: 'TxDefaultProfile',
                      chargingSchedule: { limit: 120 } 
                    } 
                  }} 
                 />
                 <CommandBtn 
                  action="SetChargingProfile" 
                  label={`Limit 180kW`} 
                  payload={{ 
                    connectorId: 1, 
                    csChargingProfiles: { 
                      chargingProfileId: Math.floor(Math.random()*1000), 
                      stackLevel: selectedStack, 
                      chargingProfilePurpose: 'TxDefaultProfile',
                      chargingSchedule: { limit: 180 } 
                    } 
                  }} 
                  variant="success"
                 />
                 <CommandBtn 
                  action="SetChargingProfile" 
                  label={`FULL 240kW`} 
                  payload={{ 
                    connectorId: 1, 
                    csChargingProfiles: { 
                      chargingProfileId: Math.floor(Math.random()*1000), 
                      stackLevel: selectedStack, 
                      chargingProfilePurpose: 'TxDefaultProfile',
                      chargingSchedule: { limit: 240 } 
                    } 
                  }} 
                  variant="success"
                 />
                 <div className="col-span-2 mt-2">
                    <CommandBtn 
                      action="ClearChargingProfile" 
                      label={`Clear Stack ${selectedStack}`} 
                      payload={{ connectorId: 1, stackLevel: selectedStack }} 
                      variant="danger"
                    />
                 </div>
               </div>
             </div>
          </div>
        )}
      </div>
      
      <div className="p-4 bg-slate-950/60 border-t border-slate-800 text-[9px] font-bold text-slate-600 flex justify-between uppercase tracking-widest">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
          <span>OCPP-J v1.6</span>
        </div>
        <span className="text-slate-700">Simulator Hub v1.6.4</span>
      </div>
    </div>
  );
};

export default RMSPanel;
