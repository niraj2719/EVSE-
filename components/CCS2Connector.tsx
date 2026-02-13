
import React from 'react';
import { CCSState } from '../types';

interface CCS2ConnectorProps {
  state: CCSState;
}

const CCS2Connector: React.FC<CCS2ConnectorProps> = ({ state }) => {
  const isConnected = state !== CCSState.Unmated;
  const isCharging = state === CCSState.PowerDelivery;
  const isHandshaking = [CCSState.Initialize, CCSState.CableCheck, CCSState.Precharge].includes(state);

  const getPinColor = () => {
    if (isCharging) return 'bg-orange-500 shadow-[0_0_20px_rgba(249,115,22,0.8)] animate-pulse';
    if (isHandshaking) return 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.5)]';
    if (isConnected) return 'bg-blue-500';
    return 'bg-slate-600';
  };

  return (
    <div className="relative w-56 h-56 flex flex-col items-center justify-center bg-slate-900 rounded-[3.5rem] border-4 border-slate-800 shadow-2xl overflow-hidden ring-1 ring-white/5">
      {/* Background Flow Animation */}
      {isCharging && (
        <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden">
          <div className="absolute inset-0 flex flex-col justify-around rotate-12 scale-150">
             {[...Array(6)].map((_, i) => (
               <div key={i} className="h-px w-full bg-gradient-to-r from-transparent via-blue-500 to-transparent animate-flow-fast" style={{ animationDelay: `${i * 0.5}s` }}></div>
             ))}
          </div>
        </div>
      )}

      {/* Type 2 Segment */}
      <div className="flex flex-col gap-2 items-center mb-1 scale-110 relative z-10">
        <div className="flex gap-2">
            {[1,2,3].map(i => <div key={i} className={`w-4 h-4 rounded-full ${isConnected ? 'bg-blue-400' : 'bg-slate-700'} border-2 border-slate-950 shadow-inner transition-colors duration-700`}></div>)}
        </div>
        <div className="flex gap-5">
            {[1,2].map(i => <div key={i} className={`w-5 h-5 rounded-full ${isConnected ? 'bg-blue-400' : 'bg-slate-700'} border-2 border-slate-950 shadow-inner transition-colors duration-700`}></div>)}
        </div>
        <div className="flex gap-2">
            {[1,2].map(i => <div key={i} className={`w-4 h-4 rounded-full ${isConnected ? 'bg-blue-400' : 'bg-slate-700'} border-2 border-slate-950 shadow-inner transition-colors duration-700`}></div>)}
        </div>
      </div>

      {/* High-Power DC Pins */}
      <div className="flex gap-8 mt-4 scale-110 relative z-10">
        <div className={`w-12 h-12 rounded-full ${getPinColor()} border-4 border-slate-950 shadow-inner transition-all duration-500`}></div>
        <div className={`w-12 h-12 rounded-full ${getPinColor()} border-4 border-slate-950 shadow-inner transition-all duration-500`}></div>
      </div>

      <div className="mt-6 text-[10px] font-black tracking-[0.4em] text-slate-600 uppercase relative z-10">CCS Combo 2</div>
      
      {/* Charge Flow Particles */}
      {isCharging && (
        <div className="absolute bottom-0 inset-x-0 h-1.5 flex justify-center gap-1 overflow-hidden">
           {[...Array(5)].map((_, i) => (
             <div key={i} className="w-4 h-full bg-blue-500 animate-flow-particle" style={{ animationDelay: `${i * 0.2}s` }}></div>
           ))}
        </div>
      )}

      {isHandshaking && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-amber-500 animate-pulse"></div>
      )}

      <style>{`
        @keyframes flow-fast {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @keyframes flow-particle {
          0% { opacity: 0; transform: translateY(10px); }
          50% { opacity: 1; }
          100% { opacity: 0; transform: translateY(-10px); }
        }
        .animate-flow-fast { animation: flow-fast 1.5s linear infinite; }
        .animate-flow-particle { animation: flow-particle 0.8s ease-in-out infinite; }
      `}</style>
    </div>
  );
};

export default CCS2Connector;
