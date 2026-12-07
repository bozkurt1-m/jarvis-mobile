import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'panel' | 'chat' | 'models' | 'system' | 'notes' | 'memory' | 'settings' | 'mic' | 'stop' | 'send' | 'plus' | 'history';

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: string }) {
  const p = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'panel' && (<><Circle cx="12" cy="12" r="8.5" {...p} /><Circle cx="12" cy="12" r="3.2" {...p} /></>)}
      {name === 'chat' && <Path d="M4 5h16v11H9l-5 4z" {...p} />}
      {name === 'models' && (<><Path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" {...p} /><Path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" {...p} /></>)}
      {name === 'system' && (<><Rect x="6" y="6" width="12" height="12" rx="2" {...p} /><Path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" {...p} /></>)}
      {name === 'notes' && (<><Rect x="5" y="3" width="14" height="18" rx="2" {...p} /><Path d="M9 8h6M9 12h6M9 16h3" {...p} /></>)}
      {name === 'memory' && (<><Path d="M4 7c0-2 3.6-3 8-3s8 1 8 3-3.6 3-8 3-8-1-8-3z" {...p} /><Path d="M4 7v5c0 2 3.6 3 8 3s8-1 8-3V7M4 12v5c0 2 3.6 3 8 3s8-1 8-3v-5" {...p} /></>)}
      {name === 'settings' && (<><Path d="M4 7h10M18 7h2M4 17h2M10 17h10" {...p} /><Circle cx="16" cy="7" r="2" {...p} /><Circle cx="8" cy="17" r="2" {...p} /></>)}
      {name === 'mic' && (<><Rect x="9" y="3" width="6" height="11" rx="3" {...p} /><Path d="M5 11a7 7 0 0014 0M12 18v3" {...p} /></>)}
      {name === 'stop' && <Rect x="6" y="6" width="12" height="12" rx="2" fill={color} />}
      {name === 'send' && <Path d="M4 12l16-8-6 17-3-7z" {...p} />}
      {name === 'plus' && <Path d="M12 5v14M5 12h14" {...p} />}
      {name === 'history' && (<><Circle cx="12" cy="12" r="8.5" {...p} /><Path d="M12 7v5l3 2" {...p} /></>)}
    </Svg>
  );
}
