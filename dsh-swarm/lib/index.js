// @ts-check
import { Config as HostConfig, apply as hostApply, inject as hostInject } from '../src/host/index.js';

export const name = 'dsh-swarm';
export const inject = hostInject;
export const Config = HostConfig;

export function apply(ctx, config) {
  return hostApply(ctx, config);
}
