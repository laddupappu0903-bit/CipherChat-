import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineConnection } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineConnection();
  if (isOnline) return null;

  return (
    <div
      role="alert"
      className="fixed top-2 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-amber-500/90 text-slate-950 text-xs font-semibold flex items-center gap-1.5 shadow-lg backdrop-blur-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline — Cached Vault Active</span>
    </div>
  );
};
