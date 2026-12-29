// 祭壇ステージの id と、3Dの部品の対応
import type { ComponentType } from 'react';

import type { StageId } from '@/lib/gacha/altar-stage';

import { AquaStage } from './aqua';
import { CakeStage } from './cake';
import { GoldStage } from './gold';
import { IceStage } from './ice';
import { LiveStage } from './live';
import { MatsuriStage } from './matsuri';
import { NightStage } from './night';
import type { StageProps } from './parts';
import { RoseStage } from './rose';
import { SakuraStage } from './sakura';
import { WoodStage } from './wood';

export const STAGES: Record<StageId, ComponentType<StageProps>> = { wood: WoodStage, night: NightStage, live: LiveStage, sakura: SakuraStage, gold: GoldStage, cake: CakeStage, aqua: AquaStage, matsuri: MatsuriStage, rose: RoseStage, ice: IceStage };
