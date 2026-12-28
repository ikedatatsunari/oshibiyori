// 祭壇ステージの id と、3Dの部品の対応
import type { ComponentType } from 'react';

import type { StageId } from '@/lib/gacha/altar-stage';

import { AquaStage } from './aqua';
import { CakeStage } from './cake';
import { LiveStage } from './live';
import { NightStage } from './night';
import type { StageProps } from './parts';

export const STAGES: Record<StageId, ComponentType<StageProps>> = { live: LiveStage, night: NightStage, cake: CakeStage, aqua: AquaStage };
