"use client";
import React from 'react';

export default function PageLoader() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white/95 backdrop-blur-xl ua-modal-enter">
      <div className="relative">
        {/* Outer Glow / Ring */}
        <div className="absolute inset-0 bg-orange-400/20 rounded-[2.5rem] blur-2xl animate-pulse"></div>
        
        {/* Branded Logo Container */}
        <div className="relative bg-white p-8 rounded-[3rem] shadow-2xl shadow-orange-100 border border-orange-100 flex flex-col items-center">
          <div className="relative w-24 h-24 mb-6">
            <img 
              src="/logo.png" 
              alt="Loading" 
              className="w-full h-full object-contain ua-float"
            />
            
            {/* Circular Loading Ring (useAnimations inspired) */}
            <div className="absolute inset-[-12px] border-t-2 border-l-2 border-orange-500/60 rounded-full ua-spin"></div>
            <div className="absolute inset-[-12px] border-b-2 border-r-2 border-amber-400/30 rounded-full ua-spin" style={{ animationDirection: 'reverse', animationDuration: '1.4s' }}></div>
          </div>

          <div className="flex flex-col items-center">
            <h3 className="text-xl font-black text-slate-900 tracking-tight">EduStream AI</h3>
            <div className="flex gap-1.5 mt-3">
              <span className="w-2 h-2 rounded-full bg-orange-500 animate-bounce" style={{ animationDelay: '0s' }}></span>
              <span className="w-2 h-2 rounded-full bg-orange-400 animate-bounce" style={{ animationDelay: '0.2s' }}></span>
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '0.4s' }}></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
