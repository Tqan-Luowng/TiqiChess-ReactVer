import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { HomeScreen } from './components/home/HomeScreen.tsx';
import { MatchScreen } from './components/match/MatchScreen.tsx';
import { ReviewScreen } from './components/review/ReviewScreen.tsx';
import { SettingsScreen } from './components/settings/SettingsScreen.tsx';
import { useMatchController } from './hooks/useMatchController.ts';
import { createOperaGameSeed, useReviewSession } from './hooks/useReviewSession.ts';
import { useSettings } from './hooks/useSettings.ts';

type ScreenId = 'home' | 'match' | 'review' | 'settings';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

function TiqiChessRoot() {
  const { settings, updateSettings, resetSettings } = useSettings();
  const matchController = useMatchController(settings);
  const reviewSession = useReviewSession(settings);

  const [screen, setScreen] = useState<ScreenId>('home');
  const [returnFromSettings, setReturnFromSettings] = useState<ScreenId>('home');

  const openSettingsFrom = (from: ScreenId) => {
    setReturnFromSettings(from);
    setScreen('settings');
  };

  const openReview = () => {
    const seed = matchController.exportSessionReviewSeed();
    if (seed && seed.moves.length > 0) {
      reviewSession.loadSeed(seed, true);
    } else if (!reviewSession.seed) {
      reviewSession.loadSeed(createOperaGameSeed(), false);
    }
    setScreen('review');
  };

  if (screen === 'match') {
    return (
      <MatchScreen
        controller={matchController}
        settings={settings}
        onToggleSound={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
        onBackHome={() => setScreen('home')}
        onOpenOptions={() => openSettingsFrom('match')}
        onOpenReview={openReview}
      />
    );
  }

  if (screen === 'review') {
    return (
      <ReviewScreen
        review={reviewSession}
        settings={settings}
        onBackHome={() => setScreen('home')}
        onLoadOperaSample={() => reviewSession.loadSeed(createOperaGameSeed(), true)}
      />
    );
  }

  if (screen === 'settings') {
    return (
      <SettingsScreen
        settings={settings}
        onUpdate={updateSettings}
        onReset={resetSettings}
        onBack={() => setScreen(returnFromSettings)}
      />
    );
  }

  return (
    <HomeScreen
      settings={settings}
      hasRecentMatch={(matchController.gameState?.moves.length ?? 0) > 0}
      onStartMatch={(botLevel, playerColor, devTwoPlayer) => {
        matchController.startNewMatch({ botLevel, playerColor, devTwoPlayer });
        setScreen('match');
      }}
      onOpenReview={openReview}
      onOpenSettings={() => openSettingsFrom('home')}
    />
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TiqiChessRoot />
    </QueryClientProvider>
  );
}
