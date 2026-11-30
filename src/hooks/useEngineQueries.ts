import { useMutation, useQuery } from '@tanstack/react-query';
import { tiqiApi } from '../services/apiClient.ts';

export function useHealthQuery() {
  return useQuery({
    queryKey: ['engine-health'],
    queryFn: () => tiqiApi.getHealth(),
    staleTime: 30_000,
    retry: 1,
  });
}

export function useBotsQuery() {
  return useQuery({
    queryKey: ['bots-catalog'],
    queryFn: () => tiqiApi.listBots(),
    staleTime: 60_000,
    retry: 1,
  });
}

export function useBotMoveMutation() {
  return useMutation({
    mutationFn: tiqiApi.computeBotMove,
  });
}

export function useOfferDrawMutation() {
  return useMutation({
    mutationFn: tiqiApi.offerDraw,
  });
}

export function useLiveMoveMutation() {
  return useMutation({
    mutationFn: tiqiApi.evaluateLiveMove,
  });
}

export function useSandboxAnalysisMutation() {
  return useMutation({
    mutationFn: tiqiApi.analyzeSandbox,
  });
}

export function useFullReviewMutation() {
  return useMutation({
    mutationFn: tiqiApi.analyzeFullReview,
  });
}
