import { useState } from 'react';
import { FileAudio, Languages, Mic, Search } from 'lucide-react';
import { CampusRoute } from '../types';
import { SmartMatchPanel } from './SmartMatchPanel';
import { VoiceMode, VoiceStudioPanel } from './VoiceStudioPanel';

type AssistantTab = VoiceMode | 'match';

interface AssistantViewProps {
  routes: CampusRoute[];
  onInspectRoute: (routeId: string) => void;
}

const TABS: Array<{ id: AssistantTab; label: string; icon: typeof Mic }> = [
  { id: 'voice', label: 'Voice Advisor', icon: Mic },
  { id: 'translate', label: 'Live Translate', icon: Languages },
  { id: 'transcribe', label: 'Transcribe', icon: FileAudio },
  { id: 'match', label: 'Smart Match', icon: Search },
];

export function AssistantView({ routes, onInspectRoute }: AssistantViewProps) {
  const [tab, setTab] = useState<AssistantTab>('voice');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-hairline pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-[-0.015em] text-ink">
            Commute studio
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Converse hands-free, translate announcements in real time, transcribe audio, or match routes by description.
          </p>
        </div>

        <div
          className="inline-flex p-1 bg-surface-subtle rounded-lg self-start sm:self-auto overflow-x-auto max-w-full"
          role="tablist"
        >
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'bg-surface text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'match' ? (
        <SmartMatchPanel routes={routes} onInspectRoute={onInspectRoute} />
      ) : (
        <VoiceStudioPanel mode={tab} />
      )}
    </div>
  );
}
