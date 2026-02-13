
import React, { useEffect, useRef } from 'react';
import { OcppMessage } from '../types';
import { ICONS } from '../constants';

interface LoggerProps {
  messages: OcppMessage[];
}

const Logger: React.FC<LoggerProps> = ({ messages }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to top on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [messages]);

  const downloadLogs = () => {
    if (messages.length === 0) return;
    
    const logContent = messages
      .map((msg) => {
        const timestamp = new Date(msg.timestamp).toISOString();
        const isPlc = msg.type === 'PLC';
        
        // Correctly label based on protocol type
        let dir = '';
        if (isPlc) {
          dir = msg.direction === 'OUT' ? 'EVSE -> EV' : 'EV -> EVSE';
        } else {
          dir = msg.direction === 'OUT' ? 'CP -> CSMS' : 'CSMS -> CP';
        }

        const label = msg.type === 'CALL' ? 'REQ' : (isPlc ? 'PHY' : 'CONF');
        return `[${timestamp}] ${dir} | ${label} | Action: ${msg.action || 'Result'}\nData: ${JSON.stringify(msg.payload, null, 2)}\n${'-'.repeat(60)}`;
      })
      .join('\n\n');

    const blob = new Blob([logContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `voltflow_session_logs_${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-slate-900/95 backdrop-blur-xl rounded-[2.5rem] border border-slate-800 flex flex-col h-full overflow-hidden shadow-2xl ring-1 ring-white/5">
      {/* Fixed Header */}
      <div className="px-6 py-5 border-b border-slate-800/60 flex items-center justify-between bg-slate-950/40 flex-shrink-0">
        <div className="flex items-center gap-4">
          <div className="bg-blue-500/10 p-2 rounded-xl border border-blue-500/20 shadow-inner">
            <ICONS.Terminal className="text-blue-400 w-5 h-5" />
          </div>
          <div>
            <h2 className="text-[11px] font-black text-slate-100 uppercase tracking-[0.25em]">Protocol Traffic</h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
                <p className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Dual-Stack Monitoring (PLC + OCPP)</p>
              </span>
            </div>
          </div>
        </div>
        
        <button 
          onClick={downloadLogs}
          disabled={messages.length === 0}
          className="group flex items-center gap-2.5 bg-slate-800/80 hover:bg-slate-700 disabled:opacity-20 text-slate-200 px-3 py-2 rounded-xl text-[9px] font-black uppercase transition-all border border-slate-700/50 shadow-xl"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="group-hover:-translate-y-0.5 transition-transform"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
          Export
        </button>
      </div>
      
      {/* High-Contrast Scrollable Terminal Frame */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-5 mono bg-black/30 custom-scrollbar selection:bg-blue-500/30"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-800 gap-5 opacity-40">
            <ICONS.Terminal className="w-10 h-10 text-slate-600 animate-pulse" />
            <p className="text-[10px] font-black uppercase tracking-[0.4em]">Listening for Data Packets...</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {messages.map((msg, idx) => {
              const isReq = msg.type === 'CALL';
              const isPlc = msg.type === 'PLC';
              
              return (
                <div 
                  key={`${msg.id}-${idx}`}
                  className={`relative group p-4 rounded-3xl border transition-all duration-300 ${
                    isPlc 
                      ? 'bg-purple-950/10 border-purple-900/20' 
                      : msg.direction === 'OUT' 
                        ? 'bg-blue-950/10 border-blue-900/10' 
                        : 'bg-emerald-950/10 border-emerald-900/10'
                  }`}
                >
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center gap-2">
                      <span className={`font-black px-2 py-0.5 rounded-lg text-[8px] uppercase tracking-[0.1em] ${
                        isPlc 
                          ? 'bg-purple-600 text-white' 
                          : msg.direction === 'OUT' ? 'bg-blue-500 text-white' : 'bg-emerald-500 text-slate-950'
                      }`}>
                        {isPlc 
                          ? (msg.direction === 'OUT' ? 'EVSE → EV (PLC)' : 'EV → EVSE (PLC)') 
                          : (msg.direction === 'OUT' ? 'CP → CSMS' : 'CSMS → CP')}
                      </span>
                      <span className="text-slate-700 font-bold text-[8px] uppercase tracking-widest">{msg.id}</span>
                    </div>
                    <span className="text-slate-500 text-[9px] font-black tabular-nums">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>
                  
                  <div className={`flex items-center gap-4 mb-3 border-l-2 pl-3 py-0.5 ${isPlc ? 'border-purple-800/60' : 'border-slate-800/60'}`}>
                    <div className="flex flex-col">
                      <span className="text-[7px] text-slate-600 font-black uppercase tracking-widest">Protocol Layer</span>
                      <span className={`text-[10px] font-black ${isPlc ? 'text-purple-400' : (isReq ? 'text-blue-400' : 'text-emerald-400')}`}>
                        {isPlc ? 'Physical (HomePlug GP)' : 'Digital (OCPP 1.6-J)'}
                      </span>
                    </div>
                    {msg.action && (
                      <div className="flex flex-col">
                        <span className="text-[7px] text-slate-600 font-black uppercase tracking-widest">Action Code</span>
                        <span className={`text-[10px] font-black uppercase ${isPlc ? 'text-white' : 'text-amber-500'}`}>{msg.action}</span>
                      </div>
                    )}
                  </div>

                  <div className={`relative rounded-xl border overflow-hidden ${isPlc ? 'bg-purple-950/30 border-purple-900/30' : 'bg-slate-950/60 border-slate-800/50'}`}>
                    <div className={`flex items-center justify-between px-3 py-1 border-b ${isPlc ? 'bg-purple-900/20 border-purple-800/30' : 'bg-slate-900/50 border-slate-800/50'}`}>
                      <span className={`text-[8px] font-black uppercase tracking-[0.2em] ${isPlc ? 'text-purple-300' : (isReq ? 'text-blue-400' : 'text-emerald-400')}`}>
                        {isPlc ? 'RAW_PLC_FRAME' : (isReq ? 'JSON_REQUEST' : 'JSON_RESPONSE')}
                      </span>
                    </div>
                    <div className="p-3 overflow-x-auto">
                      <code className={`text-[9px] leading-relaxed block scrollbar-hide ${isPlc ? 'text-purple-200' : 'text-emerald-500/90'}`}>
                        {JSON.stringify(msg.payload, null, 2)}
                      </code>
                    </div>
                  </div>
                  
                  {isPlc && (
                    <div className="mt-2 flex items-center gap-1.5 px-1 opacity-60">
                       <div className="w-1 h-1 rounded-full bg-purple-400"></div>
                       <span className="text-[7px] font-black text-purple-400 uppercase tracking-widest">Signal Level Attenuation Characterization (SLAC) pairing</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fixed Footer */}
      <div className="px-6 py-3 bg-slate-950/80 border-t border-slate-800 flex justify-between items-center flex-shrink-0">
        <div className="flex items-center gap-2 text-slate-700 font-black text-[8px] uppercase tracking-[0.3em]">
          <ICONS.Activity className="w-3 h-3" />
          <span>Capture Buffer: {messages.length} / 100</span>
        </div>
      </div>
    </div>
  );
};

export default Logger;
