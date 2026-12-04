import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bike,
  Cloud,
  CloudLightning,
  CloudRain,
  Compass,
  Flame,
  Gamepad2,
  Heart,
  LocateFixed,
  MapPin,
  Maximize2,
  Minus,
  Navigation,
  OctagonAlert,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Siren,
  Store as StoreIcon,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import courierPortraitImg from '../assets/images/courier_driver_portrait_1796242642621.jpg';
import { routeGameAudio } from '../lib/gameAudio';

interface LiveDeliveryMapProps {
  storeName: string;
  neighborhood: string;
  progress: number;
  etaMinutes: number;
  liveStep: number;
  stageLabel: string;
  fulfillmentType: 'delivery' | 'pickup';
  courierName?: string;
  distanceRemainingKm?: number;
  isPreview?: boolean;
}

type InspectPin = 'store' | 'courier' | 'destination' | null;
type GamePhase = 'OFF' | 'READY' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';
type LaneIndex = -1 | 0 | 1;
type CourseEntityKind = 'coin' | 'boost' | 'cone';
type LayoutId =
  | 'kilimani_ave'
  | 'westlands_ring'
  | 'cbd_grid'
  | 'lavington_parkway'
  | 'ngong_express';
type LightColor = 'green' | 'amber' | 'red';
type CarStyle = 'sedan' | 'taxi' | 'van' | 'matatu';
type WeatherCondition = 'sunny' | 'partly_cloudy' | 'light_rain' | 'storm';
type PedBehaviorState = 'waiting' | 'crossing' | 'hurrying' | 'strolling';
type PedAccessory = 'none' | 'backpack' | 'tote';

interface WeatherSnapshot {
  condition: WeatherCondition;
  tempC: number;
  label: string;
  detail: string;
}

interface CourseEntitySeed {
  id: string;
  progress: number;
  lane: LaneIndex;
  kind: CourseEntityKind;
}

interface PlacedCourseEntity extends CourseEntitySeed {
  x: number;
  y: number;
  collected?: boolean;
}

interface TrafficLightSeed {
  id: string;
  progress: number;
  cycleOffsetSec: number;
  label: string;
}

interface TrafficLightRuntime extends TrafficLightSeed {
  x: number;
  y: number;
  angle: number;
  signalX: number;
  signalY: number;
  state: LightColor;
  walkActive: boolean;
  walkBlink: boolean;
  redRemainingSec: number;
  evaluated?: boolean;
  safeStopAwarded?: boolean;
}

interface SpeedLightSeed {
  id: string;
  progress: number;
  limitKmh: number;
}

interface SpeedLightRuntime extends SpeedLightSeed {
  x: number;
  y: number;
  angle: number;
  poleX: number;
  poleY: number;
  triggered?: boolean;
  flashing?: boolean;
}

interface TrafficCarSeed {
  id: string;
  progress: number;
  lane: LaneIndex;
  speedPctPerSec: number;
  style: CarStyle;
}

interface TrafficCarRuntime extends TrafficCarSeed {
  visualLane: number;
  targetLane: LaneIndex;
  turnSignal: -1 | 0 | 1;
  isBraking: boolean;
  x: number;
  y: number;
  angle: number;
  nearMissed?: boolean;
  hitCooldownUntil: number;
}

interface PedestrianSeed {
  id: string;
  progress: number;
  mode: 'crosswalk' | 'sidewalk';
  lightId?: string;
  side: -1 | 1;
  speed: number;
  shirtColor: string;
  hairColor: string;
  accessory: PedAccessory;
  phaseOffset: number;
}

interface PedestrianRuntime extends PedestrianSeed {
  x: number;
  y: number;
  lanePos: number;
  facingAngle: number;
  stridePhase: number;
  behaviorState: PedBehaviorState;
  hitCooldownUntil: number;
}

interface PoliceCarRuntime {
  id: string;
  progress: number;
  visualLane: number;
  targetLane: LaneIndex;
  x: number;
  y: number;
  angle: number;
  speedBoost: number;
  nextRamAllowedAt: number;
}

interface RoadCrosswalkDetail {
  id: string;
  lightId: string;
  progress: number;
  x: number;
  y: number;
  angle: number;
}

interface RoadStreetLampDetail {
  x: number;
  y: number;
}

interface RoadGeometryDetails {
  leftDividerD: string;
  rightDividerD: string;
  leftEdgeD: string;
  rightEdgeD: string;
  crosswalks: RoadCrosswalkDetail[];
  laneArrows: Array<{ x: number; y: number; angle: number }>;
  streetLamps: RoadStreetLampDetail[];
}

interface GameLayoutConfig {
  id: LayoutId;
  name: string;
  subtitle: string;
  difficulty: 'Smooth' | 'Balanced' | 'Fast' | 'Express' | 'Intense';
  distanceKm: number;
  pathD: string;
  orderOrigin: { x: number; y: number };
  pickupDest: { x: number; y: number };
  entities: CourseEntitySeed[];
  trafficLights: TrafficLightSeed[];
  speedLights: SpeedLightSeed[];
  cars: TrafficCarSeed[];
  pedestrians: PedestrianSeed[];
}

interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  tone: 'accent' | 'gold' | 'danger' | 'police';
}

interface ConfettiDot {
  id: number;
  dx: number;
  dy: number;
  color: string;
  size: number;
}

// Standard Telemetry Route (Store -> User Dropoff)
const TELEMETRY_ROUTE_PATH_D =
  'M 84 246 L 176 232 Q 190 229 194 217 A 22 22 0 0 1 231 196 L 284 128 Q 302 106 334 106 L 424 106 Q 452 106 466 132 L 486 176 Q 498 202 524 198 L 564 190';
const TELEMETRY_STORE_POINT = { x: 84, y: 246 };
const TELEMETRY_DEST_POINT = { x: 564, y: 190 };

const TELEMETRY_LIGHTS: TrafficLightSeed[] = [
  { id: 'tel-tl1', progress: 34, cycleOffsetSec: 1.8, label: 'Kilimani Junction' },
  { id: 'tel-tl2', progress: 72, cycleOffsetSec: 6.1, label: 'Ring Rd Crossing' },
];

const TELEMETRY_PEDESTRIANS: PedestrianSeed[] = [
  {
    id: 'tel-p1',
    progress: 34.8,
    mode: 'crosswalk',
    lightId: 'tel-tl1',
    side: -1,
    speed: 1.5,
    shirtColor: '#38BDF8',
    hairColor: '#1E1B18',
    accessory: 'backpack',
    phaseOffset: 0.2,
  },
  {
    id: 'tel-p2',
    progress: 34.3,
    mode: 'crosswalk',
    lightId: 'tel-tl1',
    side: 1,
    speed: 1.35,
    shirtColor: '#F43F5E',
    hairColor: '#292524',
    accessory: 'tote',
    phaseOffset: 0.9,
  },
  {
    id: 'tel-p3',
    progress: 72.8,
    mode: 'crosswalk',
    lightId: 'tel-tl2',
    side: 1,
    speed: 1.45,
    shirtColor: '#F59E0B',
    hairColor: '#1C1917',
    accessory: 'none',
    phaseOffset: 0.4,
  },
  {
    id: 'tel-p4',
    progress: 16,
    mode: 'sidewalk',
    side: -1,
    speed: 1.1,
    shirtColor: '#10B981',
    hairColor: '#111827',
    accessory: 'tote',
    phaseOffset: 0,
  },
  {
    id: 'tel-p5',
    progress: 56,
    mode: 'sidewalk',
    side: 1,
    speed: 1.18,
    shirtColor: '#A855F7',
    hairColor: '#27272A',
    accessory: 'backpack',
    phaseOffset: 1.7,
  },
];

const TELEMETRY_CARS: TrafficCarSeed[] = [
  { id: 'tel-c1', progress: 22, lane: 0.45 as LaneIndex, speedPctPerSec: 2.3, style: 'taxi' },
  { id: 'tel-c2', progress: 58, lane: -0.45 as LaneIndex, speedPctPerSec: 2.0, style: 'sedan' },
];

const LANE_SPACING_PX = 10;
const BEST_SCORE_STORAGE_KEY = 'comer_route_game_best';
const SIGNAL_CYCLE_SEC = 9.5; // 0..4.4 green, 4.4..5.8 amber, 5.8..9.5 red (walk)

// Deterministic Nairobi microclimate mapping per user neighborhood
function getWeatherForNeighborhood(neighborhood: string): WeatherSnapshot {
  const norm = neighborhood.trim().toLowerCase();
  if (norm.includes('westland')) {
    return {
      condition: 'sunny',
      tempC: 25,
      label: 'Sunny',
      detail: 'Clear afternoon light across Westlands',
    };
  }
  if (norm.includes('lavington')) {
    return {
      condition: 'sunny',
      tempC: 24,
      label: 'Warm Sun',
      detail: 'Crisp sunbeams over Lavington trees',
    };
  }
  if (norm.includes('karen')) {
    return {
      condition: 'light_rain',
      tempC: 18,
      label: 'Misty Rain',
      detail: 'Cool highland drizzle & wet tarmac',
    };
  }
  if (norm.includes('kileleshwa')) {
    return {
      condition: 'light_rain',
      tempC: 20,
      label: 'Passing Shower',
      detail: 'Light tropical shower along Ring Rd',
    };
  }
  if (norm.includes('south')) {
    return {
      condition: 'storm',
      tempC: 19,
      label: 'Afternoon Rain',
      detail: 'Steady rain & slick roads in South B/C',
    };
  }
  if (norm.includes('cbd')) {
    return {
      condition: 'partly_cloudy',
      tempC: 22,
      label: 'Overcast',
      detail: 'Cool cloud cover over Central Business District',
    };
  }
  if (norm.includes('kilimani')) {
    return {
      condition: 'partly_cloudy',
      tempC: 23,
      label: 'Breezy Clouds',
      detail: 'Drifting Nairobi clouds & mild sun',
    };
  }
  // Fallback deterministic hash
  let hash = 0;
  for (let i = 0; i < norm.length; i += 1) {
    hash = (hash * 31 + norm.charCodeAt(i)) % 4;
  }
  if (hash === 0) {
    return { condition: 'sunny', tempC: 25, label: 'Sunny', detail: 'Clear skies' };
  }
  if (hash === 1) {
    return { condition: 'light_rain', tempC: 20, label: 'Light Rain', detail: 'Passing drizzle' };
  }
  if (hash === 2) {
    return { condition: 'storm', tempC: 19, label: 'Rain Shower', detail: 'Wet road conditions' };
  }
  return { condition: 'partly_cloudy', tempC: 22, label: 'Partly Cloudy', detail: 'Cool breeze' };
}

function getWeatherPreset(condition: WeatherCondition, neighborhood: string): WeatherSnapshot {
  switch (condition) {
    case 'sunny':
      return {
        condition: 'sunny',
        tempC: 25,
        label: 'Sunny',
        detail: `Clear sunlit roads in ${neighborhood}`,
      };
    case 'partly_cloudy':
      return {
        condition: 'partly_cloudy',
        tempC: 22,
        label: 'Cloudy',
        detail: `Cool drifting clouds over ${neighborhood}`,
      };
    case 'light_rain':
      return {
        condition: 'light_rain',
        tempC: 20,
        label: 'Light Rain',
        detail: `Passing drizzle & damp streets in ${neighborhood}`,
      };
    case 'storm':
      return {
        condition: 'storm',
        tempC: 18,
        label: 'Heavy Rain',
        detail: `Wet tarmac & headlights active in ${neighborhood}`,
      };
  }
}

// 5 Playable Game Layouts: Ordering Location -> Store Pickup Point
const GAME_LAYOUTS: GameLayoutConfig[] = [
  {
    id: 'kilimani_ave',
    name: 'Kilimani Boulevard',
    subtitle: 'Argwings Kodhek → Pickup Hub',
    difficulty: 'Smooth',
    distanceKm: 3.8,
    pathD:
      'M 68 274 L 172 254 Q 196 248 206 226 L 238 158 Q 254 122 296 118 L 418 112 Q 452 110 472 138 L 494 176 Q 512 204 544 190 L 584 128',
    orderOrigin: { x: 68, y: 274 },
    pickupDest: { x: 584, y: 128 },
    entities: [
      { id: 'ka-c1', progress: 9, lane: 0, kind: 'coin' },
      { id: 'ka-h1', progress: 15, lane: 0, kind: 'cone' },
      { id: 'ka-c2', progress: 18, lane: -1, kind: 'coin' },
      { id: 'ka-b1', progress: 24, lane: 1, kind: 'boost' },
      { id: 'ka-h2', progress: 35, lane: 1, kind: 'cone' },
      { id: 'ka-c3', progress: 40, lane: -1, kind: 'coin' },
      { id: 'ka-c4', progress: 48, lane: 0, kind: 'coin' },
      { id: 'ka-h3', progress: 55, lane: -1, kind: 'cone' },
      { id: 'ka-b2', progress: 64, lane: 1, kind: 'boost' },
      { id: 'ka-h4', progress: 73, lane: 0, kind: 'cone' },
      { id: 'ka-c5', progress: 79, lane: -1, kind: 'coin' },
      { id: 'ka-h5', progress: 86, lane: 1, kind: 'cone' },
      { id: 'ka-c6', progress: 92, lane: 0, kind: 'coin' },
    ],
    trafficLights: [
      { id: 'ka-tl1', progress: 29, cycleOffsetSec: 1.2, label: 'Yaya Signal' },
      { id: 'ka-tl2', progress: 68, cycleOffsetSec: 5.4, label: 'Ring Rd Signal' },
    ],
    speedLights: [{ id: 'ka-sl1', progress: 51, limitKmh: 50 }],
    cars: [
      { id: 'ka-car1', progress: 19, lane: 1, speedPctPerSec: 3.1, style: 'taxi' },
      { id: 'ka-car2', progress: 43, lane: 0, speedPctPerSec: 2.6, style: 'sedan' },
      { id: 'ka-car3', progress: 60, lane: -1, speedPctPerSec: 3.5, style: 'van' },
      { id: 'ka-car4', progress: 81, lane: 0, speedPctPerSec: 2.4, style: 'matatu' },
    ],
    pedestrians: [
      {
        id: 'ka-p1',
        progress: 29.8,
        mode: 'crosswalk',
        lightId: 'ka-tl1',
        side: -1,
        speed: 1.55,
        shirtColor: '#38BDF8',
        hairColor: '#1E1B18',
        accessory: 'backpack',
        phaseOffset: 0.2,
      },
      {
        id: 'ka-p2',
        progress: 29.4,
        mode: 'crosswalk',
        lightId: 'ka-tl1',
        side: 1,
        speed: 1.42,
        shirtColor: '#F59E0B',
        hairColor: '#292524',
        accessory: 'tote',
        phaseOffset: 1.1,
      },
      {
        id: 'ka-p3',
        progress: 68.8,
        mode: 'crosswalk',
        lightId: 'ka-tl2',
        side: 1,
        speed: 1.48,
        shirtColor: '#F43F5E',
        hairColor: '#111827',
        accessory: 'none',
        phaseOffset: 0.4,
      },
      {
        id: 'ka-p4',
        progress: 14,
        mode: 'sidewalk',
        side: -1,
        speed: 1.15,
        shirtColor: '#FBBF24',
        hairColor: '#1C1917',
        accessory: 'tote',
        phaseOffset: 0,
      },
      {
        id: 'ka-p5',
        progress: 47,
        mode: 'sidewalk',
        side: 1,
        speed: 1.25,
        shirtColor: '#10B981',
        hairColor: '#27272A',
        accessory: 'backpack',
        phaseOffset: 1.5,
      },
      {
        id: 'ka-p6',
        progress: 84,
        mode: 'sidewalk',
        side: -1,
        speed: 1.05,
        shirtColor: '#A855F7',
        hairColor: '#18181B',
        accessory: 'none',
        phaseOffset: 3.1,
      },
    ],
  },
  {
    id: 'westlands_ring',
    name: 'Westlands Ring Circuit',
    subtitle: 'Ordering Point → Mall Pickup',
    difficulty: 'Fast',
    distanceKm: 4.6,
    pathD:
      'M 62 84 L 182 88 Q 226 92 238 134 L 266 232 Q 282 274 334 272 L 424 268 Q 466 266 476 222 L 494 148 Q 508 106 546 106 L 584 108',
    orderOrigin: { x: 62, y: 84 },
    pickupDest: { x: 584, y: 108 },
    entities: [
      { id: 'wr-c1', progress: 10, lane: 1, kind: 'coin' },
      { id: 'wr-h1', progress: 16, lane: -1, kind: 'cone' },
      { id: 'wr-b1', progress: 21, lane: 0, kind: 'boost' },
      { id: 'wr-c2', progress: 27, lane: 1, kind: 'coin' },
      { id: 'wr-h2', progress: 37, lane: 0, kind: 'cone' },
      { id: 'wr-c3', progress: 44, lane: -1, kind: 'coin' },
      { id: 'wr-h3', progress: 52, lane: 1, kind: 'cone' },
      { id: 'wr-b2', progress: 59, lane: -1, kind: 'boost' },
      { id: 'wr-c4', progress: 65, lane: 0, kind: 'coin' },
      { id: 'wr-h4', progress: 74, lane: 1, kind: 'cone' },
      { id: 'wr-c5', progress: 80, lane: -1, kind: 'coin' },
      { id: 'wr-h5', progress: 88, lane: 0, kind: 'cone' },
      { id: 'wr-c6', progress: 94, lane: 1, kind: 'coin' },
    ],
    trafficLights: [
      { id: 'wr-tl1', progress: 33, cycleOffsetSec: 4.8, label: 'Waiyaki Gate' },
      { id: 'wr-tl2', progress: 71, cycleOffsetSec: 1.5, label: 'Sarit Signal' },
    ],
    speedLights: [
      { id: 'wr-sl1', progress: 18, limitKmh: 50 },
      { id: 'wr-sl2', progress: 62, limitKmh: 50 },
    ],
    cars: [
      { id: 'wr-car1', progress: 14, lane: 0, speedPctPerSec: 3.4, style: 'sedan' },
      { id: 'wr-car2', progress: 30, lane: -1, speedPctPerSec: 2.8, style: 'van' },
      { id: 'wr-car3', progress: 48, lane: 1, speedPctPerSec: 3.6, style: 'taxi' },
      { id: 'wr-car4', progress: 66, lane: -1, speedPctPerSec: 3.1, style: 'matatu' },
      { id: 'wr-car5', progress: 84, lane: 1, speedPctPerSec: 2.7, style: 'sedan' },
    ],
    pedestrians: [
      {
        id: 'wr-p1',
        progress: 33.8,
        mode: 'crosswalk',
        lightId: 'wr-tl1',
        side: -1,
        speed: 1.58,
        shirtColor: '#F59E0B',
        hairColor: '#1E1B18',
        accessory: 'tote',
        phaseOffset: 0.4,
      },
      {
        id: 'wr-p2',
        progress: 71.8,
        mode: 'crosswalk',
        lightId: 'wr-tl2',
        side: 1,
        speed: 1.5,
        shirtColor: '#EC4899',
        hairColor: '#292524',
        accessory: 'backpack',
        phaseOffset: 0.8,
      },
      {
        id: 'wr-p3',
        progress: 22,
        mode: 'sidewalk',
        side: 1,
        speed: 1.15,
        shirtColor: '#38BDF8',
        hairColor: '#1C1917',
        accessory: 'none',
        phaseOffset: 0.5,
      },
      {
        id: 'wr-p4',
        progress: 55,
        mode: 'sidewalk',
        side: -1,
        speed: 1.25,
        shirtColor: '#10B981',
        hairColor: '#111827',
        accessory: 'backpack',
        phaseOffset: 1.9,
      },
      {
        id: 'wr-p5',
        progress: 86,
        mode: 'sidewalk',
        side: 1,
        speed: 1.05,
        shirtColor: '#F43F5E',
        hairColor: '#27272A',
        accessory: 'tote',
        phaseOffset: 2.4,
      },
    ],
  },
  {
    id: 'cbd_grid',
    name: 'CBD Express Grid',
    subtitle: 'Downtown Order → Central Pickup',
    difficulty: 'Intense',
    distanceKm: 4.1,
    pathD:
      'M 70 278 L 70 144 Q 70 108 106 108 L 246 108 Q 282 108 282 144 L 282 222 Q 282 258 318 258 L 434 258 Q 470 258 470 222 L 470 118 Q 470 84 506 84 L 580 84',
    orderOrigin: { x: 70, y: 278 },
    pickupDest: { x: 580, y: 84 },
    entities: [
      { id: 'cb-c1', progress: 8, lane: -1, kind: 'coin' },
      { id: 'cb-h1', progress: 14, lane: 1, kind: 'cone' },
      { id: 'cb-h2', progress: 24, lane: 0, kind: 'cone' },
      { id: 'cb-b1', progress: 29, lane: -1, kind: 'boost' },
      { id: 'cb-c2', progress: 35, lane: 1, kind: 'coin' },
      { id: 'cb-h3', progress: 44, lane: -1, kind: 'cone' },
      { id: 'cb-c3', progress: 50, lane: 0, kind: 'coin' },
      { id: 'cb-h4', progress: 58, lane: 1, kind: 'cone' },
      { id: 'cb-b2', progress: 64, lane: 0, kind: 'boost' },
      { id: 'cb-c4', progress: 73, lane: -1, kind: 'coin' },
      { id: 'cb-h5', progress: 80, lane: 0, kind: 'cone' },
      { id: 'cb-h6', progress: 88, lane: -1, kind: 'cone' },
      { id: 'cb-c5', progress: 93, lane: 1, kind: 'coin' },
    ],
    trafficLights: [
      { id: 'cb-tl1', progress: 20, cycleOffsetSec: 5.5, label: 'Kenyatta Ave' },
      { id: 'cb-tl2', progress: 53, cycleOffsetSec: 2.1, label: 'Moi Ave Light' },
      { id: 'cb-tl3', progress: 83, cycleOffsetSec: 7.4, label: 'Pickup Cross' },
    ],
    speedLights: [
      { id: 'cb-sl1', progress: 38, limitKmh: 50 },
      { id: 'cb-sl2', progress: 69, limitKmh: 50 },
    ],
    cars: [
      { id: 'cb-car1', progress: 12, lane: 0, speedPctPerSec: 3.0, style: 'taxi' },
      { id: 'cb-car2', progress: 26, lane: 1, speedPctPerSec: 2.5, style: 'matatu' },
      { id: 'cb-car3', progress: 41, lane: 0, speedPctPerSec: 3.4, style: 'sedan' },
      { id: 'cb-car4', progress: 61, lane: -1, speedPctPerSec: 2.9, style: 'van' },
      { id: 'cb-car5', progress: 76, lane: 1, speedPctPerSec: 3.2, style: 'taxi' },
      { id: 'cb-car6', progress: 90, lane: 0, speedPctPerSec: 2.7, style: 'sedan' },
    ],
    pedestrians: [
      {
        id: 'cb-p1',
        progress: 20.8,
        mode: 'crosswalk',
        lightId: 'cb-tl1',
        side: -1,
        speed: 1.65,
        shirtColor: '#38BDF8',
        hairColor: '#1E1B18',
        accessory: 'backpack',
        phaseOffset: 0.1,
      },
      {
        id: 'cb-p2',
        progress: 20.4,
        mode: 'crosswalk',
        lightId: 'cb-tl1',
        side: 1,
        speed: 1.48,
        shirtColor: '#A855F7',
        hairColor: '#18181B',
        accessory: 'tote',
        phaseOffset: 0.6,
      },
      {
        id: 'cb-p3',
        progress: 53.8,
        mode: 'crosswalk',
        lightId: 'cb-tl2',
        side: 1,
        speed: 1.56,
        shirtColor: '#F43F5E',
        hairColor: '#292524',
        accessory: 'none',
        phaseOffset: 0.3,
      },
      {
        id: 'cb-p4',
        progress: 83.8,
        mode: 'crosswalk',
        lightId: 'cb-tl3',
        side: -1,
        speed: 1.52,
        shirtColor: '#FACC15',
        hairColor: '#1C1917',
        accessory: 'backpack',
        phaseOffset: 0.2,
      },
      {
        id: 'cb-p5',
        progress: 34,
        mode: 'sidewalk',
        side: 1,
        speed: 1.2,
        shirtColor: '#10B981',
        hairColor: '#111827',
        accessory: 'tote',
        phaseOffset: 0.9,
      },
      {
        id: 'cb-p6',
        progress: 66,
        mode: 'sidewalk',
        side: -1,
        speed: 1.25,
        shirtColor: '#FB923C',
        hairColor: '#27272A',
        accessory: 'backpack',
        phaseOffset: 2.3,
      },
    ],
  },
  {
    id: 'lavington_parkway',
    name: 'Lavington Tree Parkway',
    subtitle: 'Gitanga Order → Junction Pickup',
    difficulty: 'Balanced',
    distanceKm: 4.4,
    pathD:
      'M 58 192 Q 112 268 178 248 Q 238 228 264 148 Q 292 78 362 96 Q 422 112 448 194 Q 478 274 548 232 L 590 198',
    orderOrigin: { x: 58, y: 192 },
    pickupDest: { x: 590, y: 198 },
    entities: [
      { id: 'lv-c1', progress: 11, lane: 0, kind: 'coin' },
      { id: 'lv-h1', progress: 18, lane: -1, kind: 'cone' },
      { id: 'lv-b1', progress: 24, lane: 1, kind: 'boost' },
      { id: 'lv-c2', progress: 31, lane: -1, kind: 'coin' },
      { id: 'lv-h2', progress: 42, lane: 1, kind: 'cone' },
      { id: 'lv-c3', progress: 48, lane: 0, kind: 'coin' },
      { id: 'lv-h3', progress: 57, lane: 0, kind: 'cone' },
      { id: 'lv-b2', progress: 65, lane: -1, kind: 'boost' },
      { id: 'lv-c4', progress: 73, lane: 1, kind: 'coin' },
      { id: 'lv-h4', progress: 82, lane: -1, kind: 'cone' },
      { id: 'lv-c5', progress: 91, lane: 0, kind: 'coin' },
    ],
    trafficLights: [
      { id: 'lv-tl1', progress: 36, cycleOffsetSec: 5.0, label: 'James Gichuru' },
      { id: 'lv-tl2', progress: 76, cycleOffsetSec: 1.9, label: 'Valley Arcade' },
    ],
    speedLights: [
      { id: 'lv-sl1', progress: 26, limitKmh: 50 },
      { id: 'lv-sl2', progress: 62, limitKmh: 50 },
    ],
    cars: [
      { id: 'lv-car1', progress: 15, lane: 1, speedPctPerSec: 2.9, style: 'sedan' },
      { id: 'lv-car2', progress: 39, lane: -1, speedPctPerSec: 3.3, style: 'van' },
      { id: 'lv-car3', progress: 54, lane: 0, speedPctPerSec: 2.6, style: 'taxi' },
      { id: 'lv-car4', progress: 79, lane: 1, speedPctPerSec: 3.1, style: 'matatu' },
    ],
    pedestrians: [
      {
        id: 'lv-p1',
        progress: 36.8,
        mode: 'crosswalk',
        lightId: 'lv-tl1',
        side: -1,
        speed: 1.5,
        shirtColor: '#10B981',
        hairColor: '#1E1B18',
        accessory: 'tote',
        phaseOffset: 0.3,
      },
      {
        id: 'lv-p2',
        progress: 76.8,
        mode: 'crosswalk',
        lightId: 'lv-tl2',
        side: 1,
        speed: 1.54,
        shirtColor: '#38BDF8',
        hairColor: '#292524',
        accessory: 'backpack',
        phaseOffset: 0.7,
      },
      {
        id: 'lv-p3',
        progress: 19,
        mode: 'sidewalk',
        side: 1,
        speed: 1.12,
        shirtColor: '#F59E0B',
        hairColor: '#18181B',
        accessory: 'none',
        phaseOffset: 0.4,
      },
      {
        id: 'lv-p4',
        progress: 61,
        mode: 'sidewalk',
        side: -1,
        speed: 1.2,
        shirtColor: '#F43F5E',
        hairColor: '#111827',
        accessory: 'backpack',
        phaseOffset: 1.4,
      },
    ],
  },
  {
    id: 'ngong_express',
    name: 'Ngong Rd Dualway',
    subtitle: 'Karen Order → Prestige Pickup',
    difficulty: 'Express',
    distanceKm: 5.2,
    pathD:
      'M 54 276 L 198 276 Q 238 276 254 238 L 288 156 Q 306 116 348 116 L 434 116 Q 474 116 490 156 L 516 218 Q 532 252 570 242 L 594 234',
    orderOrigin: { x: 54, y: 276 },
    pickupDest: { x: 594, y: 234 },
    entities: [
      { id: 'ng-c1', progress: 9, lane: 1, kind: 'coin' },
      { id: 'ng-b1', progress: 15, lane: 0, kind: 'boost' },
      { id: 'ng-h1', progress: 22, lane: 0, kind: 'cone' },
      { id: 'ng-c2', progress: 27, lane: -1, kind: 'coin' },
      { id: 'ng-h2', progress: 38, lane: 1, kind: 'cone' },
      { id: 'ng-c3', progress: 44, lane: -1, kind: 'coin' },
      { id: 'ng-b2', progress: 52, lane: 0, kind: 'boost' },
      { id: 'ng-h3', progress: 58, lane: 1, kind: 'cone' },
      { id: 'ng-c4', progress: 64, lane: 0, kind: 'coin' },
      { id: 'ng-h4', progress: 73, lane: -1, kind: 'cone' },
      { id: 'ng-c5', progress: 83, lane: 1, kind: 'coin' },
      { id: 'ng-h5', progress: 90, lane: 0, kind: 'cone' },
      { id: 'ng-c6', progress: 95, lane: -1, kind: 'coin' },
    ],
    trafficLights: [
      { id: 'ng-tl1', progress: 31, cycleOffsetSec: 5.7, label: 'Junction Mall' },
      { id: 'ng-tl2', progress: 67, cycleOffsetSec: 2.3, label: 'Adams Arcade' },
      { id: 'ng-tl3', progress: 86, cycleOffsetSec: 6.9, label: 'Prestige Plaza' },
    ],
    speedLights: [
      { id: 'ng-sl1', progress: 19, limitKmh: 50 },
      { id: 'ng-sl2', progress: 55, limitKmh: 50 },
    ],
    cars: [
      { id: 'ng-car1', progress: 13, lane: -1, speedPctPerSec: 3.4, style: 'matatu' },
      { id: 'ng-car2', progress: 29, lane: 1, speedPctPerSec: 2.8, style: 'taxi' },
      { id: 'ng-car3', progress: 46, lane: 0, speedPctPerSec: 3.6, style: 'sedan' },
      { id: 'ng-car4', progress: 63, lane: -1, speedPctPerSec: 3.0, style: 'van' },
      { id: 'ng-car5', progress: 79, lane: 1, speedPctPerSec: 3.3, style: 'matatu' },
      { id: 'ng-car6', progress: 92, lane: 0, speedPctPerSec: 2.9, style: 'taxi' },
    ],
    pedestrians: [
      {
        id: 'ng-p1',
        progress: 31.8,
        mode: 'crosswalk',
        lightId: 'ng-tl1',
        side: -1,
        speed: 1.6,
        shirtColor: '#F43F5E',
        hairColor: '#1E1B18',
        accessory: 'backpack',
        phaseOffset: 0.2,
      },
      {
        id: 'ng-p2',
        progress: 67.8,
        mode: 'crosswalk',
        lightId: 'ng-tl2',
        side: 1,
        speed: 1.55,
        shirtColor: '#F59E0B',
        hairColor: '#292524',
        accessory: 'tote',
        phaseOffset: 0.5,
      },
      {
        id: 'ng-p3',
        progress: 86.8,
        mode: 'crosswalk',
        lightId: 'ng-tl3',
        side: -1,
        speed: 1.5,
        shirtColor: '#38BDF8',
        hairColor: '#111827',
        accessory: 'none',
        phaseOffset: 0.1,
      },
      {
        id: 'ng-p4',
        progress: 24,
        mode: 'sidewalk',
        side: 1,
        speed: 1.2,
        shirtColor: '#10B981',
        hairColor: '#18181B',
        accessory: 'tote',
        phaseOffset: 0.8,
      },
      {
        id: 'ng-p5',
        progress: 75,
        mode: 'sidewalk',
        side: -1,
        speed: 1.15,
        shirtColor: '#A855F7',
        hairColor: '#27272A',
        accessory: 'backpack',
        phaseOffset: 1.9,
      },
    ],
  },
];

function readInitialBestScore(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function samplePathAtOffsetPx(
  pathEl: SVGPathElement,
  totalLength: number,
  pct: number,
  offsetPx = 0
): { x: number; y: number; angle: number; nx: number; ny: number } {
  const dist = (Math.max(0, Math.min(100, pct)) / 100) * totalLength;
  const pt = pathEl.getPointAtLength(dist);
  const ahead = pathEl.getPointAtLength(Math.min(totalLength, dist + 6));
  const behind = pathEl.getPointAtLength(Math.max(0, dist - 6));
  const dx = ahead.x - behind.x;
  const dy = ahead.y - behind.y;
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;
  const nx = -ty;
  const ny = tx;
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);
  return {
    x: pt.x + nx * offsetPx,
    y: pt.y + ny * offsetPx,
    angle,
    nx,
    ny,
  };
}

function samplePathAtProgress(
  pathEl: SVGPathElement,
  totalLength: number,
  pct: number,
  laneOffsetUnits = 0
) {
  return samplePathAtOffsetPx(pathEl, totalLength, pct, laneOffsetUnits * LANE_SPACING_PX);
}

function getTrafficSignalPhase(
  elapsedSec: number,
  cycleOffsetSec: number
): { state: LightColor; walkActive: boolean; walkBlink: boolean; redRemainingSec: number } {
  const t = (elapsedSec + cycleOffsetSec) % SIGNAL_CYCLE_SEC;
  if (t < 4.4) {
    return { state: 'green', walkActive: false, walkBlink: false, redRemainingSec: 0 };
  }
  if (t < 5.8) {
    return { state: 'amber', walkActive: false, walkBlink: false, redRemainingSec: 0 };
  }
  const redRemaining = Math.max(0, SIGNAL_CYCLE_SEC - t);
  return {
    state: 'red',
    walkActive: true,
    walkBlink: redRemaining <= 1.15,
    redRemainingSec: redRemaining,
  };
}

function buildRoadGeometryDetails(
  pathEl: SVGPathElement,
  lights: TrafficLightSeed[]
): RoadGeometryDetails {
  const totalLength = pathEl.getTotalLength();
  if (!totalLength) {
    return {
      leftDividerD: '',
      rightDividerD: '',
      leftEdgeD: '',
      rightEdgeD: '',
      crosswalks: [],
      laneArrows: [],
      streetLamps: [],
    };
  }

  const samples = 95;
  const leftDivPts: string[] = [];
  const rightDivPts: string[] = [];
  const leftEdgePts: string[] = [];
  const rightEdgePts: string[] = [];

  for (let i = 0; i <= samples; i += 1) {
    const pct = (i / samples) * 100;
    const ld = samplePathAtOffsetPx(pathEl, totalLength, pct, -5.2);
    const rd = samplePathAtOffsetPx(pathEl, totalLength, pct, 5.2);
    const le = samplePathAtOffsetPx(pathEl, totalLength, pct, -17.5);
    const re = samplePathAtOffsetPx(pathEl, totalLength, pct, 17.5);
    const cmd = i === 0 ? 'M' : 'L';
    leftDivPts.push(`${cmd} ${ld.x.toFixed(1)} ${ld.y.toFixed(1)}`);
    rightDivPts.push(`${cmd} ${rd.x.toFixed(1)} ${rd.y.toFixed(1)}`);
    leftEdgePts.push(`${cmd} ${le.x.toFixed(1)} ${le.y.toFixed(1)}`);
    rightEdgePts.push(`${cmd} ${re.x.toFixed(1)} ${re.y.toFixed(1)}`);
  }

  const crosswalks: RoadCrosswalkDetail[] = lights.map((tl, idx) => {
    const pt = samplePathAtOffsetPx(pathEl, totalLength, tl.progress + 0.8, 0);
    return {
      id: `cw-${tl.id}-${idx}`,
      lightId: tl.id,
      progress: tl.progress + 0.8,
      x: pt.x,
      y: pt.y,
      angle: pt.angle,
    };
  });

  const arrowPcts = [11, 25, 43, 59, 77, 91];
  const laneArrows = arrowPcts.map((pct) => {
    const pt = samplePathAtOffsetPx(pathEl, totalLength, pct, 0);
    return { x: pt.x, y: pt.y, angle: pt.angle };
  });

  const lampPcts = [8, 21, 37, 49, 63, 79, 91];
  const streetLamps: RoadStreetLampDetail[] = lampPcts.map((pct, i) => {
    const sidePx = i % 2 === 0 ? -24 : 24;
    const pt = samplePathAtOffsetPx(pathEl, totalLength, pct, sidePx);
    return { x: pt.x, y: pt.y };
  });

  return {
    leftDividerD: leftDivPts.join(' '),
    rightDividerD: rightDivPts.join(' '),
    leftEdgeD: leftEdgePts.join(' '),
    rightEdgeD: rightEdgePts.join(' '),
    crosswalks,
    laneArrows,
    streetLamps,
  };
}

function carPalette(style: CarStyle): { body: string; roof: string; stripe?: string } {
  switch (style) {
    case 'taxi':
      return { body: '#FACC15', roof: '#FEF08A', stripe: '#111827' };
    case 'van':
      return { body: '#3B82F6', roof: '#93C5FD' };
    case 'matatu':
      return { body: '#10B981', roof: '#6EE7B7', stripe: '#F59E0B' };
    default:
      return { body: '#E11D48', roof: '#FDA4AF' };
  }
}

// Top-down articulated human Pedestrian SVG Sprite
function PedestrianSprite({ ped }: { ped: PedestrianRuntime }) {
  const legSwing = Math.sin(ped.stridePhase) * 2.4;
  const armSwing = -Math.sin(ped.stridePhase) * 2.2;
  const isWaiting = ped.behaviorState === 'waiting';
  const isHurrying = ped.behaviorState === 'hurrying';

  return (
    <g transform={`translate(${ped.x}, ${ped.y}) rotate(${ped.facingAngle})`}>
      {/* Ground contact shadow */}
      <ellipse cx="0" cy="0.6" rx="4.4" ry="3.4" fill="rgba(0,0,0,0.28)" />

      {/* Left & Right Walking Legs / Shoes */}
      <ellipse
        cx={isWaiting ? 0.6 : legSwing}
        cy="-2.0"
        rx="2.1"
        ry="1.15"
        fill="#1E293B"
      />
      <ellipse
        cx={isWaiting ? 0.6 : -legSwing}
        cy="2.0"
        rx="2.1"
        ry="1.15"
        fill="#0F172A"
      />

      {/* Articulated Left & Right Swinging Arms + Hands */}
      <g transform={`translate(${isWaiting ? 0.4 : armSwing}, -3.3)`}>
        <rect x="-1.6" y="-0.8" width="3.2" height="1.5" rx="0.7" fill={ped.shirtColor} />
        <circle cx="1.7" cy="-0.05" r="0.85" fill="#D99B72" />
      </g>
      <g transform={`translate(${isWaiting ? 0.4 : -armSwing}, 3.3)`}>
        <rect x="-1.6" y="-0.7" width="3.2" height="1.5" rx="0.7" fill={ped.shirtColor} />
        <circle cx="1.7" cy="0.05" r="0.85" fill="#D99B72" />
        {ped.accessory === 'tote' && (
          <rect
            x="0.4"
            y="0.5"
            width="2.4"
            height="2.1"
            rx="0.6"
            fill="#FBBF24"
            stroke="#78350F"
            strokeWidth="0.45"
          />
        )}
      </g>

      {/* Optional Backpack on back */}
      {ped.accessory === 'backpack' && (
        <rect
          x="-3.4"
          y="-2.1"
          width="2.2"
          height="4.2"
          rx="0.9"
          fill="#334155"
          stroke="#0F172A"
          strokeWidth="0.5"
        />
      )}

      {/* Torso / Jacket */}
      <ellipse
        cx="0"
        cy="0"
        rx="2.3"
        ry="3.4"
        fill={ped.shirtColor}
        stroke="#FFFFFF"
        strokeWidth="0.7"
      />

      {/* Head & Hair Crown */}
      <circle cx="0.9" cy="0" r="2.05" fill="#D99B72" stroke="#1F2937" strokeWidth="0.45" />
      <path
        d="M -0.8 -1.6 A 1.9 1.9 0 0 1 1.7 -1.5 L 1.2 0 L 1.7 1.5 A 1.9 1.9 0 0 1 -0.8 1.6 Z"
        fill={ped.hairColor}
      />

      {/* Subtle urgency ring if hurrying across crosswalk */}
      {isHurrying && (
        <circle r="6.2" fill="none" stroke="#F59E0B" strokeWidth="0.8" strokeOpacity="0.65" />
      )}
    </g>
  );
}

// Detailed Animated Crosswalk with Walk/Don't-Walk Beacons
function CrosswalkVisual({
  cw,
  light,
}: {
  cw: RoadCrosswalkDetail;
  light?: TrafficLightRuntime;
}) {
  const walkActive = light ? light.walkActive : false;
  const walkBlink = light ? light.walkBlink : false;
  const beaconFill = walkActive ? (walkBlink ? '#F59E0B' : '#10B981') : '#EF4444';

  return (
    <g transform={`translate(${cw.x}, ${cw.y}) rotate(${cw.angle})`}>
      {/* Stop bar prior to crosswalk */}
      <line
        x1="-9.5"
        y1="-16"
        x2="-9.5"
        y2="16"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeOpacity="0.9"
      />

      {/* Walk-phase curb LED strips */}
      {walkActive && (
        <>
          <line
            x1="-5"
            y1="-17.5"
            x2="6"
            y2="-17.5"
            stroke={beaconFill}
            strokeWidth="2"
            className="comer-walk-pulse"
          />
          <line
            x1="-5"
            y1="17.5"
            x2="6"
            y2="17.5"
            stroke={beaconFill}
            strokeWidth="2"
            className="comer-walk-pulse"
          />
        </>
      )}

      {/* Zebra Stripes */}
      {[-12, -6, 0, 6, 12].map((yOff) => (
        <rect
          key={yOff}
          x="-4"
          y={yOff - 1.7}
          width="9"
          height="3.4"
          rx="0.7"
          fill={walkActive ? '#ECFDF5' : '#FFFFFF'}
          fillOpacity={walkActive ? 0.94 : 0.8}
          stroke={walkActive ? beaconFill : 'none'}
          strokeWidth={walkActive ? 0.45 : 0}
        />
      ))}

      {/* Twin Curb Pedestrian Walk/Stop Beacons */}
      {[-20, 20].map((ySide) => (
        <g key={ySide} transform={`translate(0.5, ${ySide})`}>
          <circle
            r="4.2"
            fill="#0F172A"
            stroke="#FFFFFF"
            strokeWidth="0.9"
          />
          <circle
            r="2.3"
            fill={beaconFill}
            className={walkBlink ? 'comer-walk-pulse' : ''}
          />
        </g>
      ))}
    </g>
  );
}

const RAIN_DROPS = [
  { x: 40, y: 20, d: '0s' },
  { x: 115, y: 80, d: '0.18s' },
  { x: 185, y: 12, d: '0.42s' },
  { x: 255, y: 120, d: '0.11s' },
  { x: 325, y: 45, d: '0.55s' },
  { x: 395, y: 95, d: '0.26s' },
  { x: 465, y: 28, d: '0.62s' },
  { x: 545, y: 115, d: '0.33s' },
  { x: 85, y: 190, d: '0.49s' },
  { x: 165, y: 245, d: '0.07s' },
  { x: 245, y: 205, d: '0.38s' },
  { x: 335, y: 265, d: '0.21s' },
  { x: 425, y: 185, d: '0.58s' },
  { x: 515, y: 250, d: '0.14s' },
  { x: 590, y: 160, d: '0.44s' },
];

export function LiveDeliveryMap({
  storeName,
  neighborhood,
  progress,
  etaMinutes,
  liveStep,
  stageLabel,
  fulfillmentType,
  courierName = 'Samuel K. · Express Courier',
  distanceRemainingKm,
  isPreview = false,
}: LiveDeliveryMapProps) {
  const pathRef = useRef<SVGPathElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [smoothProgress, setSmoothProgress] = useState(progress);
  const smoothProgressRef = useRef(progress);
  const [zoom, setZoom] = useState(1);
  const [focusCourier, setFocusCourier] = useState(false);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [selectedPin, setSelectedPin] = useState<InspectPin>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Weather Layer State (Dynamic based on user neighborhood + interactive override cycler)
  const [weatherOverride, setWeatherOverride] = useState<'auto' | WeatherCondition>('auto');
  const autoWeather = useMemo(() => getWeatherForNeighborhood(neighborhood), [neighborhood]);
  const activeWeather = useMemo(
    () =>
      weatherOverride === 'auto'
        ? autoWeather
        : getWeatherPreset(weatherOverride, neighborhood),
    [weatherOverride, autoWeather, neighborhood]
  );
  const isRaining =
    activeWeather.condition === 'light_rain' || activeWeather.condition === 'storm';

  const cycleWeatherMode = () => {
    const order: Array<'auto' | WeatherCondition> = [
      'auto',
      'sunny',
      'partly_cloudy',
      'light_rain',
      'storm',
    ];
    setWeatherOverride((prev) => order[(order.indexOf(prev) + 1) % order.length]);
  };

  // Interactive Route Game State
  const [gamePhase, setGamePhase] = useState<GamePhase>('OFF');
  const [selectedLayoutId, setSelectedLayoutId] = useState<LayoutId>('kilimani_ave');
  const [muted, setMuted] = useState(false);
  const [bestScore, setBestScore] = useState<number>(readInitialBestScore);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [shields, setShields] = useState(3);
  const [boostEnergy, setBoostEnergy] = useState(100);
  const [isBoosting, setIsBoosting] = useState(false);
  const [isGasPressed, setIsGasPressed] = useState(false);
  const [isBraking, setIsBraking] = useState(false);
  const [targetLane, setTargetLane] = useState<LaneIndex>(0);
  const [gameProgress, setGameProgress] = useState(0);
  const [speedKmh, setSpeedKmh] = useState(36);
  const [courseEntities, setCourseEntities] = useState<PlacedCourseEntity[]>([]);
  const [trafficLights, setTrafficLights] = useState<TrafficLightRuntime[]>([]);
  const [speedLights, setSpeedLights] = useState<SpeedLightRuntime[]>([]);
  const [trafficCars, setTrafficCars] = useState<TrafficCarRuntime[]>([]);
  const [pedestrians, setPedestrians] = useState<PedestrianRuntime[]>([]);
  const [policeCars, setPoliceCars] = useState<PoliceCarRuntime[]>([]);
  const [policeChaseSec, setPoliceChaseSec] = useState(0);
  const [wantedStars, setWantedStars] = useState(0);
  const [sirenFlashTick, setSirenFlashTick] = useState(0);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [hitFlash, setHitFlash] = useState(false);
  const [cameraFlash, setCameraFlash] = useState(false);
  const [confetti, setConfetti] = useState<ConfettiDot[]>([]);
  const [gameFollowCam, setGameFollowCam] = useState(true);
  const [roadDetails, setRoadDetails] = useState<RoadGeometryDetails>({
    leftDividerD: '',
    rightDividerD: '',
    leftEdgeD: '',
    rightEdgeD: '',
    crosswalks: [],
    laneArrows: [],
    streetLamps: [],
  });

  // Telemetry Ambient Crosswalk & Traffic Simulation State
  const [telemetryDetails, setTelemetryDetails] = useState<{
    crosswalks: RoadCrosswalkDetail[];
    lights: TrafficLightRuntime[];
    peds: PedestrianRuntime[];
    cars: TrafficCarRuntime[];
    streetLamps: RoadStreetLampDetail[];
  }>({
    crosswalks: [],
    lights: [],
    peds: [],
    cars: [],
    streetLamps: [],
  });

  const activeGameLayout = useMemo(
    () => GAME_LAYOUTS.find((l) => l.id === selectedLayoutId) || GAME_LAYOUTS[0],
    [selectedLayoutId]
  );

  const isGameActive = gamePhase !== 'OFF';
  const activePathD = isGameActive ? activeGameLayout.pathD : TELEMETRY_ROUTE_PATH_D;
  const activeStartPoint = isGameActive ? activeGameLayout.orderOrigin : TELEMETRY_STORE_POINT;
  const activeEndPoint = isGameActive ? activeGameLayout.pickupDest : TELEMETRY_DEST_POINT;

  const gameMutableRef = useRef({
    progress: 0,
    targetLane: 0 as LaneIndex,
    visualLane: 0,
    speedKmh: 36,
    gas: false,
    brake: false,
    boosting: false,
    boostEnergy: 100,
    score: 0,
    combo: 1,
    shields: 3,
    invulnUntil: 0,
    collectedIds: new Set<string>(),
    entities: [] as PlacedCourseEntity[],
    lights: [] as TrafficLightRuntime[],
    speedTraps: [] as SpeedLightRuntime[],
    cars: [] as TrafficCarRuntime[],
    peds: [] as PedestrianRuntime[],
    police: [] as PoliceCarRuntime[],
    wantedLevel: 0,
    chaseRemainingSec: 0,
    lastSirenAt: 0,
    popupId: 1,
    startTime: 0,
    elapsedSec: 0,
    camX: activeStartPoint.x,
    camY: activeStartPoint.y,
  });

  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originPanX: 0,
    originPanY: 0,
  });

  const gameSwipeRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    handledSwipe: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    handledSwipe: false,
  });

  const [routeMetrics, setRouteMetrics] = useState<{
    totalLength: number;
    x: number;
    y: number;
    angle: number;
    camX: number;
    camY: number;
  }>({
    totalLength: 620,
    x: TELEMETRY_STORE_POINT.x,
    y: TELEMETRY_STORE_POINT.y,
    angle: -8,
    camX: TELEMETRY_STORE_POINT.x,
    camY: TELEMETRY_STORE_POINT.y,
  });

  const spawnPopup = useCallback(
    (x: number, y: number, text: string, tone: FloatingPopup['tone']) => {
      const id = gameMutableRef.current.popupId++;
      setPopups((prev) => [...prev.slice(-5), { id, x, y, text, tone }]);
      window.setTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== id));
      }, 950);
    },
    []
  );

  // Telemetry Mode live animated crosswalks, pedestrians & cars
  useEffect(() => {
    if (isGameActive) return;
    let rafId = 0;
    let elapsed = 0;
    let last = performance.now();

    const pedState: PedestrianRuntime[] = TELEMETRY_PEDESTRIANS.map((seed) => ({
      ...seed,
      x: 0,
      y: 0,
      lanePos: seed.mode === 'sidewalk' ? seed.side * 2.25 : seed.side * 1.95,
      facingAngle: 0,
      stridePhase: seed.phaseOffset,
      behaviorState: seed.mode === 'sidewalk' ? 'strolling' : 'waiting',
      hitCooldownUntil: 0,
    }));

    const carState: TrafficCarRuntime[] = TELEMETRY_CARS.map((seed) => ({
      ...seed,
      visualLane: seed.lane,
      targetLane: seed.lane,
      turnSignal: 0,
      isBraking: false,
      x: 0,
      y: 0,
      angle: 0,
      hitCooldownUntil: 0,
    }));

    const stepTelemetry = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      elapsed += dt;

      const pathEl = pathRef.current;
      if (pathEl) {
        const totalLength = pathEl.getTotalLength() || 620;
        const lights: TrafficLightRuntime[] = TELEMETRY_LIGHTS.map((seed) => {
          const pt = samplePathAtOffsetPx(pathEl, totalLength, seed.progress, 0);
          const sigPt = samplePathAtOffsetPx(pathEl, totalLength, seed.progress, -19);
          const phase = getTrafficSignalPhase(elapsed, seed.cycleOffsetSec);
          return {
            ...seed,
            x: pt.x,
            y: pt.y,
            angle: pt.angle,
            signalX: sigPt.x,
            signalY: sigPt.y,
            ...phase,
          };
        });

        const crosswalks: RoadCrosswalkDetail[] = lights.map((tl, idx) => {
          const pt = samplePathAtOffsetPx(pathEl, totalLength, tl.progress + 0.8, 0);
          return {
            id: `tel-cw-${idx}`,
            lightId: tl.id,
            progress: tl.progress + 0.8,
            x: pt.x,
            y: pt.y,
            angle: pt.angle,
          };
        });

        for (const ped of pedState) {
          if (ped.mode === 'crosswalk') {
            const pairedLight = lights.find((l) => l.id === ped.lightId);
            const targetCurb = -ped.side * 1.95;
            const waitCurb = ped.side * 1.95;
            const roadPt = samplePathAtOffsetPx(pathEl, totalLength, ped.progress, 0);
            const crossAngle = roadPt.angle + (ped.side > 0 ? -90 : 90);

            if (pairedLight?.walkActive) {
              const stepDir = ped.side > 0 ? -1 : 1;
              ped.lanePos += stepDir * ped.speed * dt;
              ped.stridePhase += dt * 11;
              ped.behaviorState = pairedLight.walkBlink ? 'hurrying' : 'crossing';
              ped.facingAngle = crossAngle;

              if ((stepDir > 0 && ped.lanePos >= targetCurb) || (stepDir < 0 && ped.lanePos <= targetCurb)) {
                ped.lanePos = targetCurb;
                ped.side = (ped.side * -1) as -1 | 1;
                ped.behaviorState = 'waiting';
              }
            } else if (Math.abs(ped.lanePos) < 1.8) {
              // Finish crossing quickly if mid-road when light turns green
              const stepDir = ped.side > 0 ? -1 : 1;
              ped.lanePos += stepDir * ped.speed * 1.6 * dt;
              ped.stridePhase += dt * 14;
              ped.behaviorState = 'hurrying';
              ped.facingAngle = crossAngle;
              if ((stepDir > 0 && ped.lanePos >= targetCurb) || (stepDir < 0 && ped.lanePos <= targetCurb)) {
                ped.lanePos = targetCurb;
                ped.side = (ped.side * -1) as -1 | 1;
                ped.behaviorState = 'waiting';
              }
            } else {
              ped.lanePos = waitCurb;
              ped.stridePhase = 0;
              ped.behaviorState = 'waiting';
              ped.facingAngle = crossAngle;
            }
          } else {
            ped.progress = (ped.progress + ped.side * ped.speed * 0.9 * dt + 100) % 100;
            ped.lanePos = ped.side * 1.95;
            const roadPt = samplePathAtOffsetPx(pathEl, totalLength, ped.progress, 0);
            ped.facingAngle = ped.side > 0 ? roadPt.angle : roadPt.angle + 180;
            ped.stridePhase += dt * 8.5;
            ped.behaviorState = 'strolling';
          }

          const pt = samplePathAtOffsetPx(pathEl, totalLength, ped.progress, ped.lanePos * 6.5);
          ped.x = pt.x;
          ped.y = pt.y;
        }

        for (const car of carState) {
          const upcomingStop = lights.find(
            (tl) => tl.state !== 'green' && tl.progress - car.progress > 0.8 && tl.progress - car.progress < 5.5
          );
          const pedBlocking = pedState.some(
            (p) => p.mode === 'crosswalk' && Math.abs(p.lanePos) < 1.75 && p.progress - car.progress > 0 && p.progress - car.progress < 5
          );
          car.isBraking = Boolean(upcomingStop || pedBlocking);
          const spd = car.isBraking ? car.speedPctPerSec * 0.08 : car.speedPctPerSec;
          car.progress += spd * dt;
          if (car.progress > 96) car.progress = 4;
          const pt = samplePathAtOffsetPx(pathEl, totalLength, car.progress, car.visualLane * 6);
          car.x = pt.x;
          car.y = pt.y;
          car.angle = pt.angle;
        }

        const lampPcts = [14, 30, 50, 68, 86];
        const streetLamps = lampPcts.map((pct, i) => {
          const pt = samplePathAtOffsetPx(pathEl, totalLength, pct, i % 2 === 0 ? -17 : 17);
          return { x: pt.x, y: pt.y };
        });

        setTelemetryDetails({
          crosswalks,
          lights,
          peds: pedState.map((p) => ({ ...p })),
          cars: carState.map((c) => ({ ...c })),
          streetLamps,
        });
      }

      rafId = requestAnimationFrame(stepTelemetry);
    };

    rafId = requestAnimationFrame(stepTelemetry);
    return () => cancelAnimationFrame(rafId);
  }, [isGameActive]);

  // Compute road dividers, crosswalks, streetlamps & arrows whenever active path changes in Game Mode
  useEffect(() => {
    if (!isGameActive) return;
    const raf = requestAnimationFrame(() => {
      const pathEl = pathRef.current;
      if (!pathEl) return;
      setRoadDetails(buildRoadGeometryDetails(pathEl, activeGameLayout.trafficLights));
    });
    return () => cancelAnimationFrame(raf);
  }, [isGameActive, activeGameLayout]);

  const initializeCourseForLayout = useCallback((layout: GameLayoutConfig) => {
    const pathEl = pathRef.current;
    const totalLength = pathEl?.getTotalLength() || 650;

    const entities: PlacedCourseEntity[] = layout.entities.map((seed) => {
      const pt = pathEl
        ? samplePathAtProgress(pathEl, totalLength, seed.progress, seed.lane)
        : { x: layout.orderOrigin.x, y: layout.orderOrigin.y };
      return { ...seed, x: pt.x, y: pt.y, collected: false };
    });

    const lights: TrafficLightRuntime[] = layout.trafficLights.map((seed) => {
      const pt = pathEl
        ? samplePathAtOffsetPx(pathEl, totalLength, seed.progress, 0)
        : { x: layout.orderOrigin.x, y: layout.orderOrigin.y, angle: 0, nx: 0, ny: -1 };
      const sigPt = pathEl
        ? samplePathAtOffsetPx(pathEl, totalLength, seed.progress, -23)
        : { x: pt.x, y: pt.y - 22 };
      const phase = getTrafficSignalPhase(0, seed.cycleOffsetSec);
      return {
        ...seed,
        x: pt.x,
        y: pt.y,
        angle: pt.angle,
        signalX: sigPt.x,
        signalY: sigPt.y,
        ...phase,
        evaluated: false,
        safeStopAwarded: false,
      };
    });

    const speedTraps: SpeedLightRuntime[] = layout.speedLights.map((seed) => {
      const pt = pathEl
        ? samplePathAtOffsetPx(pathEl, totalLength, seed.progress, 0)
        : { x: layout.orderOrigin.x, y: layout.orderOrigin.y, angle: 0 };
      const pole = pathEl
        ? samplePathAtOffsetPx(pathEl, totalLength, seed.progress, 23)
        : { x: pt.x, y: pt.y + 22 };
      return {
        ...seed,
        x: pt.x,
        y: pt.y,
        angle: pt.angle,
        poleX: pole.x,
        poleY: pole.y,
        triggered: false,
        flashing: false,
      };
    });

    const cars: TrafficCarRuntime[] = layout.cars.map((seed) => {
      const pt = pathEl
        ? samplePathAtProgress(pathEl, totalLength, seed.progress, seed.lane)
        : { x: layout.orderOrigin.x, y: layout.orderOrigin.y, angle: 0 };
      return {
        ...seed,
        visualLane: seed.lane,
        targetLane: seed.lane,
        turnSignal: 0,
        isBraking: false,
        x: pt.x,
        y: pt.y,
        angle: pt.angle,
        nearMissed: false,
        hitCooldownUntil: 0,
      };
    });

    const peds: PedestrianRuntime[] = layout.pedestrians.map((seed) => {
      const lanePos = seed.mode === 'sidewalk' ? seed.side * 2.28 : seed.side * 2.02;
      const pt = pathEl
        ? samplePathAtProgress(pathEl, totalLength, seed.progress, lanePos)
        : { x: layout.orderOrigin.x, y: layout.orderOrigin.y, angle: 0 };
      return {
        ...seed,
        x: pt.x,
        y: pt.y,
        lanePos,
        facingAngle:
          seed.mode === 'crosswalk'
            ? pt.angle + (seed.side > 0 ? -90 : 90)
            : seed.side > 0
            ? pt.angle
            : pt.angle + 180,
        stridePhase: seed.phaseOffset,
        behaviorState: seed.mode === 'sidewalk' ? 'strolling' : 'waiting',
        hitCooldownUntil: 0,
      };
    });

    const startPt = pathEl
      ? samplePathAtProgress(pathEl, totalLength, 0, 0)
      : { x: layout.orderOrigin.x, y: layout.orderOrigin.y, angle: 0 };

    gameMutableRef.current = {
      progress: 0,
      targetLane: 0,
      visualLane: 0,
      speedKmh: 36,
      gas: false,
      brake: false,
      boosting: false,
      boostEnergy: 100,
      score: 0,
      combo: 1,
      shields: 3,
      invulnUntil: 0,
      collectedIds: new Set<string>(),
      entities,
      lights,
      speedTraps,
      cars,
      peds,
      police: [],
      wantedLevel: 0,
      chaseRemainingSec: 0,
      lastSirenAt: 0,
      popupId: 1,
      startTime: performance.now(),
      elapsedSec: 0,
      camX: startPt.x,
      camY: startPt.y,
    };

    setCourseEntities(entities);
    setTrafficLights(lights);
    setSpeedLights(speedTraps);
    setTrafficCars(cars);
    setPedestrians(peds);
    setPoliceCars([]);
    setPoliceChaseSec(0);
    setWantedStars(0);
    setTargetLane(0);
    setGameProgress(0);
    setScore(0);
    setCombo(1);
    setShields(3);
    setBoostEnergy(100);
    setIsBoosting(false);
    setIsGasPressed(false);
    setIsBraking(false);
    setSpeedKmh(36);
    setHitFlash(false);
    setCameraFlash(false);
    setPopups([]);
    setConfetti([]);
    setRouteMetrics({
      totalLength,
      x: startPt.x,
      y: startPt.y,
      angle: startPt.angle,
      camX: startPt.x,
      camY: startPt.y,
    });
  }, []);

  const resetAndStartGame = useCallback(
    (nextPhase: 'READY' | 'PLAYING', overrideLayoutId?: LayoutId) => {
      const targetLayout =
        GAME_LAYOUTS.find((l) => l.id === (overrideLayoutId ?? selectedLayoutId)) ||
        GAME_LAYOUTS[0];
      if (overrideLayoutId) {
        setSelectedLayoutId(overrideLayoutId);
      }
      setSelectedPin(null);
      setPan({ x: 0, y: 0 });
      setGameFollowCam(true);
      setGamePhase(nextPhase);

      requestAnimationFrame(() => {
        const pathEl = pathRef.current;
        if (pathEl) {
          setRoadDetails(buildRoadGeometryDetails(pathEl, targetLayout.trafficLights));
        }
        initializeCourseForLayout(targetLayout);
      });
    },
    [selectedLayoutId, initializeCourseForLayout]
  );

  const exitGameMode = useCallback(() => {
    const gm = gameMutableRef.current;
    gm.boosting = false;
    gm.gas = false;
    gm.brake = false;
    setIsBoosting(false);
    setIsGasPressed(false);
    setIsBraking(false);
    setGamePhase('OFF');
    setCourseEntities([]);
    setTrafficLights([]);
    setSpeedLights([]);
    setTrafficCars([]);
    setPedestrians([]);
    setPoliceCars([]);
    setPoliceChaseSec(0);
    setWantedStars(0);
    setPopups([]);
    setConfetti([]);
    setHitFlash(false);
    setCameraFlash(false);
    setPan({ x: 0, y: 0 });
    setZoom(1);
    setFocusCourier(false);
  }, []);

  const steerLane = useCallback(
    (delta: -1 | 1) => {
      if (gamePhase !== 'PLAYING') return;
      const current = gameMutableRef.current.targetLane;
      const next = Math.max(-1, Math.min(1, current + delta)) as LaneIndex;
      if (next !== current) {
        gameMutableRef.current.targetLane = next;
        setTargetLane(next);
        routeGameAudio.laneSwitch(muted);
      }
    },
    [gamePhase, muted]
  );

  const setTurboBoost = useCallback(
    (active: boolean) => {
      if (gamePhase !== 'PLAYING') {
        gameMutableRef.current.boosting = false;
        setIsBoosting(false);
        return;
      }
      if (active && gameMutableRef.current.boostEnergy <= 4) {
        gameMutableRef.current.boosting = false;
        setIsBoosting(false);
        return;
      }
      gameMutableRef.current.boosting = active;
      setIsBoosting(active);
    },
    [gamePhase]
  );

  const setGasControl = useCallback(
    (active: boolean) => {
      gameMutableRef.current.gas = gamePhase === 'PLAYING' ? active : false;
      setIsGasPressed(gamePhase === 'PLAYING' ? active : false);
    },
    [gamePhase]
  );

  const setBrakeControl = useCallback(
    (active: boolean) => {
      gameMutableRef.current.brake = gamePhase === 'PLAYING' ? active : false;
      setIsBraking(gamePhase === 'PLAYING' ? active : false);
    },
    [gamePhase]
  );

  // Keyboard controls while actively playing or paused
  useEffect(() => {
    if (gamePhase !== 'PLAYING' && gamePhase !== 'PAUSED') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        if (gamePhase === 'PLAYING') {
          e.preventDefault();
          steerLane(-1);
        }
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        if (gamePhase === 'PLAYING') {
          e.preventDefault();
          steerLane(1);
        }
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        if (gamePhase === 'PLAYING') {
          e.preventDefault();
          setGasControl(true);
        }
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        if (gamePhase === 'PLAYING') {
          e.preventDefault();
          setBrakeControl(true);
        }
      } else if (e.key === ' ' || e.key === 'Shift') {
        if (gamePhase === 'PLAYING') {
          e.preventDefault();
          setTurboBoost(true);
        }
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        e.preventDefault();
        setGamePhase((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Shift') {
        setTurboBoost(false);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        setGasControl(false);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        setBrakeControl(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [gamePhase, steerLane, setTurboBoost, setGasControl, setBrakeControl]);

  // 60fps Smart Arcade Loop: Signal-Aware Pedestrians, Lane-Switching Traffic, Flanking Police, & Weather Physics
  useEffect(() => {
    if (gamePhase !== 'PLAYING') return;

    let rafId = 0;
    let lastTime = performance.now();

    const triggerPoliceChase = (
      gm: typeof gameMutableRef.current,
      now: number,
      reason: string,
      x: number,
      y: number
    ) => {
      gm.wantedLevel = Math.min(3, gm.wantedLevel + 1);
      gm.chaseRemainingSec = 11.5;
      if (gm.police.length === 0 || (gm.wantedLevel >= 2 && gm.police.length < 2)) {
        const spawnProgress = Math.max(0, gm.progress - (gm.police.length === 0 ? 7.5 : 10.5));
        const initLane = (gm.police.length === 0
          ? gm.targetLane
          : gm.targetLane === 0
          ? -1
          : 0) as LaneIndex;
        gm.police.push({
          id: `cop-${gm.police.length + 1}`,
          progress: spawnProgress,
          visualLane: initLane,
          targetLane: initLane,
          x,
          y,
          angle: 0,
          speedBoost: gm.police.length === 0 ? 1 : 0.94,
          nextRamAllowedAt: now + 1100,
        });
      }
      if (now - gm.lastSirenAt > 1400) {
        gm.lastSirenAt = now;
        routeGameAudio.policeSiren(muted);
      }
      spawnPopup(x, y - 22, reason, 'police');
    };

    const isLaneBlockedAhead = (
      gm: typeof gameMutableRef.current,
      fromProg: number,
      lane: LaneIndex,
      lookAheadPct: number,
      selfCarId?: string
    ) => {
      // Check uncollected cones
      const coneAhead = gm.entities.some(
        (ent) =>
          ent.kind === 'cone' &&
          !gm.collectedIds.has(ent.id) &&
          ent.lane === lane &&
          ent.progress > fromProg + 0.4 &&
          ent.progress < fromProg + lookAheadPct
      );
      if (coneAhead) return true;

      // Check traffic cars ahead in the target lane
      const carAhead = gm.cars.some(
        (other) =>
          other.id !== selfCarId &&
          Math.abs(other.visualLane - lane) < 0.55 &&
          other.progress > fromProg - 1.5 &&
          other.progress < fromProg + lookAheadPct
      );
      return carAhead;
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const gm = gameMutableRef.current;
      gm.elapsedSec += dt;
      const pathEl = pathRef.current;
      const totalLength = pathEl?.getTotalLength() || 650;

      // Boost & Smooth Speed Physics (with subtle wet-tarmac braking physics in Storm)
      const canBoost = gm.boosting && gm.boostEnergy > 1 && !gm.brake;
      if (canBoost) {
        gm.boostEnergy = Math.max(0, gm.boostEnergy - dt * 32);
        if (gm.boostEnergy <= 1) {
          gm.boosting = false;
          setIsBoosting(false);
        }
      } else {
        gm.boostEnergy = Math.min(100, gm.boostEnergy + dt * 15);
      }

      let targetSpeedKmh = 36;
      if (gm.brake) {
        targetSpeedKmh = 0;
      } else if (canBoost) {
        targetSpeedKmh = 84;
      } else if (gm.gas) {
        targetSpeedKmh = 56;
      }

      const wetBrakeRate = activeWeather.condition === 'storm' ? 7.2 : 9.6;
      const accelRate = gm.brake ? wetBrakeRate : canBoost ? 7.2 : 5.4;
      gm.speedKmh += (targetSpeedKmh - gm.speedKmh) * Math.min(1, dt * accelRate);
      if (gm.brake && gm.speedKmh < 1.2) gm.speedKmh = 0;

      const speedPctPerSec = (gm.speedKmh / 36) * 6.8;
      gm.progress = Math.min(100, gm.progress + speedPctPerSec * dt);
      gm.visualLane += (gm.targetLane - gm.visualLane) * Math.min(1, dt * 16);

      if (pathEl) {
        const sampled = samplePathAtProgress(pathEl, totalLength, gm.progress, gm.visualLane);
        const lookAhead = samplePathAtProgress(
          pathEl,
          totalLength,
          Math.min(100, gm.progress + 4.2),
          0
        );
        gm.camX += (lookAhead.x - gm.camX) * Math.min(1, dt * 7.5);
        gm.camY += (lookAhead.y - gm.camY) * Math.min(1, dt * 7.5);

        setRouteMetrics({
          totalLength,
          x: sampled.x,
          y: sampled.y,
          angle: sampled.angle,
          camX: gm.camX,
          camY: gm.camY,
        });

        // 1. Update Traffic Lights & Crosswalk Walk Signals
        for (const tl of gm.lights) {
          const phase = getTrafficSignalPhase(gm.elapsedSec, tl.cycleOffsetSec);
          tl.state = phase.state;
          tl.walkActive = phase.walkActive;
          tl.walkBlink = phase.walkBlink;
          tl.redRemainingSec = phase.redRemainingSec;

          const distBeforeLine = tl.progress - gm.progress;

          if (
            tl.state === 'red' &&
            !tl.safeStopAwarded &&
            distBeforeLine > 0 &&
            distBeforeLine < 3.6 &&
            gm.speedKmh <= 8
          ) {
            tl.safeStopAwarded = true;
            gm.score += 75;
            spawnPopup(tl.x, tl.y - 20, '+75 SAFE STOP', 'accent');
            routeGameAudio.safeStop(muted);
          }

          if (!tl.evaluated && gm.progress >= tl.progress && gm.progress <= tl.progress + 2.4) {
            tl.evaluated = true;
            if (tl.state === 'red' && gm.speedKmh > 12) {
              gm.combo = 1;
              setHitFlash(true);
              window.setTimeout(() => setHitFlash(false), 300);
              routeGameAudio.redLightViolation(muted);
              triggerPoliceChase(gm, now, 'RED LIGHT! POLICE!', tl.x, tl.y);
            }
          }
        }
        setTrafficLights([...gm.lights]);

        // 2. Update Speed Lights (Speed Cameras)
        for (const sl of gm.speedTraps) {
          if (!sl.triggered && Math.abs(gm.progress - sl.progress) < 1.35) {
            sl.triggered = true;
            if (gm.speedKmh > sl.limitKmh) {
              sl.flashing = true;
              gm.combo = 1;
              setCameraFlash(true);
              window.setTimeout(() => setCameraFlash(false), 260);
              routeGameAudio.speedFlash(muted);
              triggerPoliceChase(
                gm,
                now,
                `SPEEDING ${Math.round(gm.speedKmh)}! POLICE!`,
                sl.x,
                sl.y
              );
            } else {
              gm.score += 45;
              spawnPopup(sl.x, sl.y - 16, '+45 CLEAN SPEED', 'accent');
              routeGameAudio.safeStop(muted);
            }
          }
        }
        setSpeedLights([...gm.speedTraps]);

        // 3. Smart Pedestrian AI (Wait on Curb on Traffic Green, Cross Smoothly on Walk Signal)
        for (const ped of gm.peds) {
          if (ped.mode === 'crosswalk') {
            const pairedLight = gm.lights.find((l) => l.id === ped.lightId);
            const roadPt = samplePathAtOffsetPx(pathEl, totalLength, ped.progress, 0);
            const crossAngle = roadPt.angle + (ped.side > 0 ? -90 : 90);
            const targetCurb = -ped.side * 2.02;
            const waitCurb = ped.side * 2.02;
            const alreadyOnRoad = Math.abs(ped.lanePos) < 1.85;

            if (pairedLight?.walkActive && (alreadyOnRoad || pairedLight.redRemainingSec > 1.1)) {
              // Pedestrian walk signal is active: walk cleanly across the zebra stripes
              const stepDir = ped.side > 0 ? -1 : 1;
              const speedMult = pairedLight.walkBlink ? 1.45 : 1.0;
              ped.lanePos += stepDir * ped.speed * speedMult * dt;
              ped.stridePhase += dt * (pairedLight.walkBlink ? 14 : 10.5);
              ped.behaviorState = pairedLight.walkBlink ? 'hurrying' : 'crossing';
              ped.facingAngle = crossAngle;

              if (
                (stepDir > 0 && ped.lanePos >= targetCurb) ||
                (stepDir < 0 && ped.lanePos <= targetCurb)
              ) {
                ped.lanePos = targetCurb;
                ped.side = (ped.side * -1) as -1 | 1;
                ped.behaviorState = 'waiting';
                ped.stridePhase = 0;
              }
            } else if (alreadyOnRoad) {
              // Caught mid-crosswalk as signal turned back -> hurry across to safety
              const stepDir = ped.side > 0 ? -1 : 1;
              ped.lanePos += stepDir * ped.speed * 1.65 * dt;
              ped.stridePhase += dt * 15;
              ped.behaviorState = 'hurrying';
              ped.facingAngle = crossAngle;

              if (
                (stepDir > 0 && ped.lanePos >= targetCurb) ||
                (stepDir < 0 && ped.lanePos <= targetCurb)
              ) {
                ped.lanePos = targetCurb;
                ped.side = (ped.side * -1) as -1 | 1;
                ped.behaviorState = 'waiting';
                ped.stridePhase = 0;
              }
            } else {
              // Wait patiently on curb facing the road until WALK signal turns active
              ped.lanePos = waitCurb;
              ped.stridePhase = 0;
              ped.behaviorState = 'waiting';
              ped.facingAngle = crossAngle;
            }
          } else {
            // Sidewalk pedestrians stroll along the curb
            const direction = ped.side;
            ped.progress = (ped.progress + direction * ped.speed * dt + 100) % 100;
            ped.lanePos = ped.side * 2.28;
            const roadPt = samplePathAtOffsetPx(pathEl, totalLength, ped.progress, 0);
            ped.facingAngle = direction > 0 ? roadPt.angle : roadPt.angle + 180;
            ped.stridePhase += dt * 8.5;
            ped.behaviorState = 'strolling';
          }

          const pedPt = samplePathAtProgress(pathEl, totalLength, ped.progress, ped.lanePos);
          ped.x = pedPt.x;
          ped.y = pedPt.y;

          if (
            ped.mode === 'crosswalk' &&
            Math.abs(ped.lanePos) < 1.65 &&
            Math.abs(gm.progress - ped.progress) < 1.5 &&
            Math.abs(gm.visualLane - ped.lanePos) < 0.46 &&
            now > gm.invulnUntil &&
            now > ped.hitCooldownUntil
          ) {
            ped.hitCooldownUntil = now + 1500;
            gm.shields = Math.max(0, gm.shields - 1);
            gm.combo = 1;
            gm.invulnUntil = now + 1050;
            gm.speedKmh = 6;
            setHitFlash(true);
            window.setTimeout(() => setHitFlash(false), 350);
            routeGameAudio.hitHazard(muted);
            triggerPoliceChase(gm, now, 'PEDESTRIAN HIT! POLICE!', ped.x, ped.y);
          }
        }
        setPedestrians([...gm.peds]);

        // 4. Smart Traffic Car AI (Lane-Changing Overtakes + Crosswalk Yield + Brake Lights + Blinkers)
        for (const car of gm.cars) {
          let effectiveCarSpeed = car.speedPctPerSec;
          let braking = false;

          // Check upcoming red/amber signal or pedestrian currently crossing ahead
          const signalAhead = gm.lights.find(
            (tl) =>
              tl.state !== 'green' &&
              tl.progress - car.progress > 0.5 &&
              tl.progress - car.progress < 5.0
          );
          const pedCrossingAhead = gm.peds.some(
            (p) =>
              p.mode === 'crosswalk' &&
              Math.abs(p.lanePos) < 1.75 &&
              p.progress - car.progress > 0.3 &&
              p.progress - car.progress < 4.8
          );

          if (signalAhead || pedCrossingAhead) {
            effectiveCarSpeed *= 0.08;
            braking = true;
          }

          // Smart obstacle & traffic lookahead: switch lanes cleanly when safe!
          const currentLane = Math.round(car.targetLane) as LaneIndex;
          const blockedInLane = isLaneBlockedAhead(gm, car.progress, currentLane, 7.5, car.id);
          if (blockedInLane && !braking) {
            const candidateLanes: LaneIndex[] =
              currentLane === 0
                ? [-1, 1]
                : currentLane === -1
                ? [0, 1]
                : [0, -1];
            const openLane = candidateLanes.find(
              (cand) =>
                Math.abs(cand - currentLane) === 1 &&
                !isLaneBlockedAhead(gm, car.progress - 1, cand, 8.2, car.id)
            );
            if (openLane !== undefined) {
              car.targetLane = openLane;
              car.lane = openLane;
            } else {
              effectiveCarSpeed *= 0.35;
              braking = true;
            }
          }

          // Pull politely out of center lane if police sirens are closing in behind
          if (gm.police.length > 0 && car.targetLane === 0) {
            const copClose = gm.police.some(
              (cop) => car.progress - cop.progress > 0 && car.progress - cop.progress < 9
            );
            if (copClose && !isLaneBlockedAhead(gm, car.progress, 1, 7, car.id)) {
              car.targetLane = 1;
              car.lane = 1;
            }
          }

          const laneDiff = car.targetLane - car.visualLane;
          car.turnSignal = Math.abs(laneDiff) > 0.09 ? (laneDiff > 0 ? 1 : -1) : 0;
          car.visualLane += laneDiff * Math.min(1, dt * 4.8);
          car.isBraking = braking;

          car.progress += effectiveCarSpeed * dt;
          if (car.progress > 96) {
            car.progress = 8;
            car.nearMissed = false;
          }
          const carPt = samplePathAtProgress(pathEl, totalLength, car.progress, car.visualLane);
          car.x = carPt.x;
          car.y = carPt.y;
          car.angle = carPt.angle;

          const dProg = Math.abs(gm.progress - car.progress);
          const dLane = Math.abs(gm.visualLane - car.visualLane);

          if (dProg < 2.25 && dLane < 0.54 && now > gm.invulnUntil && now > car.hitCooldownUntil) {
            car.hitCooldownUntil = now + 1300;
            gm.shields = Math.max(0, gm.shields - 1);
            gm.combo = 1;
            gm.invulnUntil = now + 1000;
            gm.speedKmh = 10;
            gm.progress = Math.max(0, gm.progress - 1.6);
            setHitFlash(true);
            window.setTimeout(() => setHitFlash(false), 320);
            routeGameAudio.hitHazard(muted);
            triggerPoliceChase(gm, now, 'CAR CRASH! POLICE!', car.x, car.y);
          } else if (
            !car.nearMissed &&
            dProg < 2.3 &&
            dLane >= 0.72 &&
            dLane <= 1.28 &&
            gm.speedKmh > 40
          ) {
            car.nearMissed = true;
            gm.score += 30;
            spawnPopup(sampled.x, sampled.y - 16, '+30 NEAR MISS', 'gold');
            routeGameAudio.nearMiss(muted);
          }
        }
        setTrafficCars([...gm.cars]);

        // 5. Collectible Coins, Turbo Orbs, and Traffic Cones
        let entitiesDirty = false;
        for (const ent of gm.entities) {
          if (gm.collectedIds.has(ent.id)) continue;
          const distPct = Math.abs(gm.progress - ent.progress);
          const distLane = Math.abs(gm.visualLane - ent.lane);

          if (distPct < 2.2 && distLane < 0.56) {
            gm.collectedIds.add(ent.id);
            ent.collected = true;
            entitiesDirty = true;

            if (ent.kind === 'coin') {
              const pts = 50 * gm.combo;
              gm.score += pts;
              gm.combo = Math.min(5, gm.combo + 1);
              spawnPopup(ent.x, ent.y - 14, `+${pts}`, 'gold');
              routeGameAudio.collectCoin(muted, gm.combo);
            } else if (ent.kind === 'boost') {
              gm.boostEnergy = Math.min(100, gm.boostEnergy + 52);
              gm.score += 80;
              spawnPopup(ent.x, ent.y - 14, 'TURBO +80', 'accent');
              routeGameAudio.collectBoost(muted);
            } else if (ent.kind === 'cone') {
              if (now > gm.invulnUntil) {
                gm.shields = Math.max(0, gm.shields - 1);
                gm.combo = 1;
                gm.invulnUntil = now + 900;
                gm.speedKmh = Math.max(12, gm.speedKmh * 0.45);
                gm.progress = Math.max(0, gm.progress - 1.2);
                setHitFlash(true);
                window.setTimeout(() => setHitFlash(false), 300);
                spawnPopup(ent.x, ent.y - 14, 'CONE HIT!', 'danger');
                routeGameAudio.hitHazard(muted);
              }
            }
          }
        }
        if (entitiesDirty) {
          setCourseEntities([...gm.entities]);
        }

        // 6. Smart Police Pursuit AI (Obstacle Avoidance + Tactical Flanking)
        if (gm.chaseRemainingSec > 0 && gm.police.length > 0) {
          gm.chaseRemainingSec = Math.max(0, gm.chaseRemainingSec - dt);
          setSirenFlashTick(Math.floor(now / 145) % 2);

          if (now - gm.lastSirenAt > 2800) {
            gm.lastSirenAt = now;
            routeGameAudio.policeSiren(muted);
          }

          gm.police.forEach((cop, copIdx) => {
            const gap = gm.progress - cop.progress;
            const targetCopSpeed =
              (canBoost ? 10.6 : 7.8 + gm.wantedLevel * 0.95) * cop.speedBoost;
            const approachBonus = gap > 7 ? 3.2 : gap < 1 ? -1.4 : 0.6;
            cop.progress = Math.min(99, cop.progress + (targetCopSpeed + approachBonus) * dt);

            // Unit 0 tracks player lane directly; Unit 1 flanks adjacent lane!
            const desiredLane: LaneIndex =
              copIdx === 0
                ? gm.targetLane
                : gm.targetLane === 0
                ? -1
                : gm.targetLane === -1
                ? 0
                : 0;

            if (isLaneBlockedAhead(gm, cop.progress, desiredLane, 5.8)) {
              const alts: LaneIndex[] = [0, -1, 1];
              const clearAlt = alts.find((l) => !isLaneBlockedAhead(gm, cop.progress, l, 5.8));
              cop.targetLane = clearAlt ?? desiredLane;
            } else {
              cop.targetLane = desiredLane;
            }

            cop.visualLane += (cop.targetLane - cop.visualLane) * Math.min(1, dt * 5.6);

            const copPt = samplePathAtProgress(pathEl, totalLength, cop.progress, cop.visualLane);
            cop.x = copPt.x;
            cop.y = copPt.y;
            cop.angle = copPt.angle;

            if (
              Math.abs(gm.progress - cop.progress) < 2.15 &&
              Math.abs(gm.visualLane - cop.visualLane) < 0.55 &&
              now > gm.invulnUntil &&
              now > cop.nextRamAllowedAt
            ) {
              cop.nextRamAllowedAt = now + 1800;
              cop.progress = Math.max(0, cop.progress - 4.2);
              gm.shields = Math.max(0, gm.shields - 1);
              gm.combo = 1;
              gm.invulnUntil = now + 1150;
              setHitFlash(true);
              window.setTimeout(() => setHitFlash(false), 350);
              spawnPopup(sampled.x, sampled.y - 18, 'PULLED OVER! -1', 'police');
              routeGameAudio.hitHazard(muted);
            }
          });

          if (gm.chaseRemainingSec <= 0) {
            gm.police = [];
            gm.wantedLevel = 0;
            gm.score += 180;
            spawnPopup(sampled.x, sampled.y - 18, 'EVADED POLICE +180', 'accent');
            routeGameAudio.checkpoint(muted);
          }

          setPoliceCars([...gm.police]);
          setPoliceChaseSec(Math.ceil(gm.chaseRemainingSec));
          setWantedStars(gm.wantedLevel);
        } else if (policeCars.length > 0) {
          setPoliceCars([]);
          setPoliceChaseSec(0);
          setWantedStars(0);
        }

        if (gm.shields <= 0) {
          setShields(0);
          setScore(gm.score);
          setCombo(1);
          setBoostEnergy(Math.round(gm.boostEnergy));
          setGamePhase('GAME_OVER');
          routeGameAudio.gameOver(muted);
          return;
        }
      }

      setGameProgress(gm.progress);
      setScore(gm.score);
      setCombo(gm.combo);
      setShields(gm.shields);
      setBoostEnergy(Math.round(gm.boostEnergy));
      setSpeedKmh(Math.round(gm.speedKmh));

      if (gm.progress >= 100) {
        const integrityBonus = gm.shields * 120;
        const evadeBonus = gm.wantedLevel === 0 ? 100 : 0;
        const elapsedSec = Math.max(1, (now - gm.startTime) / 1000);
        const speedBonus = Math.max(50, Math.round(Math.max(0, 26 - elapsedSec) * 18));
        const finalScore = gm.score + integrityBonus + evadeBonus + speedBonus;
        gm.score = finalScore;
        setScore(finalScore);
        setSpeedKmh(0);
        setIsBoosting(false);
        setIsGasPressed(false);
        setIsBraking(false);

        setBestScore((prevBest) => {
          const updated = Math.max(prevBest, finalScore);
          try {
            window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(updated));
          } catch {
            // ignore storage errors
          }
          return updated;
        });

        const palette = ['#FF6B00', '#F59E0B', '#10B981', '#3B82F6', '#F43F5E'];
        const dots: ConfettiDot[] = Array.from({ length: 22 }, (_, i) => {
          const theta = (i / 22) * Math.PI * 2;
          const r = 24 + (i % 3) * 14;
          return {
            id: i,
            dx: Math.cos(theta) * r,
            dy: Math.sin(theta) * r,
            color: palette[i % palette.length],
            size: 3 + (i % 3) * 1.4,
          };
        });
        setConfetti(dots);
        setGamePhase('VICTORY');
        routeGameAudio.victory(muted);
        return;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [gamePhase, muted, spawnPopup, policeCars.length, activeWeather.condition]);

  // Smoothly interpolate courier progress in Telemetry Mode
  useEffect(() => {
    if (isGameActive) return;
    const startVal = smoothProgressRef.current;
    const targetVal = Math.max(0, Math.min(100, progress));
    if (Math.abs(targetVal - startVal) < 0.2) {
      smoothProgressRef.current = targetVal;
      setSmoothProgress(targetVal);
      return;
    }

    const duration = 900;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const current = startVal + (targetVal - startVal) * eased;
      smoothProgressRef.current = current;
      setSmoothProgress(current);
      if (elapsed < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [progress, isGameActive]);

  // Sample exact coordinates & road heading angle along the SVG route curve in Telemetry Mode
  useEffect(() => {
    if (isGameActive) return;
    const pathEl = pathRef.current;
    if (!pathEl) return;
    const totalLength = pathEl.getTotalLength();
    if (!totalLength) return;

    const sampled = samplePathAtProgress(pathEl, totalLength, smoothProgress, 0);
    setRouteMetrics({
      totalLength,
      x: sampled.x,
      y: sampled.y,
      angle: sampled.angle,
      camX: sampled.x,
      camY: sampled.y,
    });
  }, [smoothProgress, isGameActive]);

  const activeProgress = isGameActive ? gameProgress : smoothProgress;

  const completedDashOffset = useMemo(() => {
    const clamped = Math.max(0, Math.min(100, activeProgress));
    return routeMetrics.totalLength * (1 - clamped / 100);
  }, [routeMetrics.totalLength, activeProgress]);

  const remainingKm = useMemo(() => {
    if (isGameActive) {
      return Math.max(0, ((100 - gameProgress) / 100) * activeGameLayout.distanceKm).toFixed(1);
    }
    if (typeof distanceRemainingKm === 'number' && !Number.isNaN(distanceRemainingKm)) {
      return Math.max(0, distanceRemainingKm).toFixed(1);
    }
    const dist = Math.max(0.1, ((100 - smoothProgress) / 100) * 3.8);
    return smoothProgress >= 99 ? '0.1' : dist.toFixed(1);
  }, [distanceRemainingKm, smoothProgress, isGameActive, gameProgress, activeGameLayout.distanceKm]);

  const effectiveZoom = isGameActive ? (gameFollowCam ? 1.44 : 1) : zoom;

  const svgTransform = useMemo(() => {
    let anchorX = 320;
    let anchorY = 170;

    if (isGameActive) {
      if (gameFollowCam) {
        anchorX = routeMetrics.camX;
        anchorY = routeMetrics.camY;
      }
      const tx = 320 - anchorX * effectiveZoom;
      const ty = 170 - anchorY * effectiveZoom;
      return `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${effectiveZoom})`;
    }

    if (focusCourier) {
      anchorX = routeMetrics.x;
      anchorY = routeMetrics.y;
    } else if (selectedPin === 'store') {
      anchorX = TELEMETRY_STORE_POINT.x + 50;
      anchorY = TELEMETRY_STORE_POINT.y - 20;
    } else if (selectedPin === 'destination') {
      anchorX = TELEMETRY_DEST_POINT.x - 50;
      anchorY = TELEMETRY_DEST_POINT.y;
    } else if (selectedPin === 'courier') {
      anchorX = routeMetrics.x;
      anchorY = routeMetrics.y;
    }

    const tx = 320 - anchorX * effectiveZoom + pan.x;
    const ty = 170 - anchorY * effectiveZoom + pan.y;
    return `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${effectiveZoom})`;
  }, [
    effectiveZoom,
    focusCourier,
    selectedPin,
    routeMetrics.x,
    routeMetrics.y,
    routeMetrics.camX,
    routeMetrics.camY,
    pan.x,
    pan.y,
    isGameActive,
    gameFollowCam,
  ]);

  const isMoving = isGameActive ? gamePhase === 'PLAYING' && speedKmh > 2 : liveStep >= 2 && smoothProgress < 100;

  const handleFitUserAndCourier = useCallback(() => {
    if (isGameActive) return;
    const courierX = routeMetrics.x;
    const courierY = routeMetrics.y;
    const userX = TELEMETRY_DEST_POINT.x;
    const userY = TELEMETRY_DEST_POINT.y;

    const minX = Math.min(courierX, userX);
    const maxX = Math.max(courierX, userX);
    const minY = Math.min(courierY, userY);
    const maxY = Math.max(courierY, userY);

    const padX = 95;
    const padY = 75;
    const spanW = Math.max(190, maxX - minX + padX * 2);
    const spanH = Math.max(130, maxY - minY + padY * 2);

    const fitZoom = Number(
      Math.max(1, Math.min(2.05, Math.min(640 / spanW, 340 / spanH))).toFixed(2)
    );

    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    setFocusCourier(false);
    setSelectedPin(null);
    setZoom(fitZoom);
    setPan({
      x: Number(((320 - midX) * fitZoom).toFixed(1)),
      y: Number(((170 - midY) * fitZoom).toFixed(1)),
    });
  }, [isGameActive, routeMetrics.x, routeMetrics.y]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isGameActive) {
      if (gamePhase !== 'PLAYING') return;
      gameSwipeRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        handledSwipe: false,
      };
      return;
    }
    if ((e.target as HTMLElement).closest('[data-map-pin="true"]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originPanX: pan.x,
      originPanY: pan.y,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isGameActive) {
      if (!gameSwipeRef.current.active || gameSwipeRef.current.handledSwipe || gamePhase !== 'PLAYING') {
        return;
      }
      const dx = e.clientX - gameSwipeRef.current.startX;
      if (Math.abs(dx) > 22) {
        gameSwipeRef.current.handledSwipe = true;
        steerLane(dx < 0 ? -1 : 1);
      }
      return;
    }

    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragStateRef.current.moved = true;
    }
    const nextX = Math.max(-220, Math.min(220, dragStateRef.current.originPanX + dx));
    const nextY = Math.max(-130, Math.min(130, dragStateRef.current.originPanY + dy));
    setPan({ x: nextX, y: nextY });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isGameActive) {
      if (
        gameSwipeRef.current.active &&
        !gameSwipeRef.current.handledSwipe &&
        gamePhase === 'PLAYING' &&
        svgRef.current
      ) {
        const rect = svgRef.current.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        steerLane(relX < 0.5 ? -1 : 1);
      }
      gameSwipeRef.current.active = false;
      return;
    }

    if (!dragStateRef.current.active) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasMoved = dragStateRef.current.moved;
    dragStateRef.current.active = false;
    setIsDragging(false);
    if (!wasMoved && selectedPin && !(e.target as HTMLElement).closest('[data-map-pin="true"]')) {
      setSelectedPin(null);
    }
  };

  const handleResetView = () => {
    setFocusCourier(false);
    setSelectedPin(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleInspectPin = (pin: Exclude<InspectPin, null>) => {
    if (isGameActive) return;
    setSelectedPin((prev) => {
      const next = prev === pin ? null : pin;
      if (next) {
        setPan({ x: 0, y: 0 });
        if (zoom < 1.2) setZoom(1.22);
      }
      return next;
    });
  };

  const rankLabel =
    score >= 1100 ? 'S-Rank Nairobi Ace' : score >= 650 ? 'A-Rank Pro Rider' : 'B-Rank Courier';

  const WeatherIcon =
    activeWeather.condition === 'storm'
      ? CloudLightning
      : activeWeather.condition === 'light_rain'
      ? CloudRain
      : activeWeather.condition === 'partly_cloudy'
      ? Cloud
      : Sun;

  const activeCrosswalks = isGameActive ? roadDetails.crosswalks : telemetryDetails.crosswalks;
  const activeLights = isGameActive ? trafficLights : telemetryDetails.lights;
  const activePeds = isGameActive ? pedestrians : telemetryDetails.peds;
  const activeCars = isGameActive ? trafficCars : telemetryDetails.cars;
  const activeLamps = isGameActive ? roadDetails.streetLamps : telemetryDetails.streetLamps;
  const blinkOn = Math.floor(Date.now() / 220) % 2 === 0;

  return (
    <div
      className={`rounded-2xl border bg-[var(--map-terrain)] overflow-hidden relative select-none transition-colors ${
        hitFlash
          ? 'border-rose-500 ring-2 ring-rose-500/45'
          : cameraFlash
          ? 'border-amber-400 ring-2 ring-amber-300/60'
          : policeChaseSec > 0
          ? sirenFlashTick === 0
            ? 'border-blue-500/80 ring-2 ring-blue-500/30'
            : 'border-rose-500/80 ring-2 ring-rose-500/30'
          : 'border-[var(--border)]'
      }`}
    >
      {/* Speed Camera Flash Overlay */}
      {cameraFlash && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 bg-white/40 transition-opacity duration-150"
        />
      )}

      {/* Top Floating Telemetry / Game HUD Strip */}
      <div className="absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-2.5 pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {!isGameActive ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md px-3.5 py-2 shadow-sm flex items-center gap-3 max-w-[225px] sm:max-w-xs">
              <span className="w-8 h-8 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shrink-0">
                <Bike className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text)] truncate">{stageLabel}</p>
                <p className="text-[11px] text-[var(--muted)] tabular-nums truncate">
                  {fulfillmentType === 'pickup'
                    ? 'Ready for counter pickup'
                    : `${remainingKm} km away · ${etaMinutes} min ETA`}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md px-3 py-2 shadow-sm flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs">
              <div className="flex items-center gap-1.5 font-mono tabular-nums">
                <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="font-bold text-[var(--text)]">{score}</span>
                <span className="text-[10px] text-[var(--muted)]">PTS</span>
              </div>

              <span className="text-[var(--border)]" aria-hidden="true">|</span>

              <div className="flex items-center gap-1 font-mono tabular-nums">
                {[0, 1, 2].map((idx) => (
                  <Heart
                    key={idx}
                    className={`w-3.5 h-3.5 transition-transform ${
                      idx < shields
                        ? 'fill-rose-500 text-rose-500'
                        : 'text-[var(--muted)]/35 scale-90'
                    }`}
                  />
                ))}
                <span className="ml-0.5 text-[10px] font-semibold text-[var(--muted)]">
                  {shields}/3
                </span>
              </div>

              <span className="text-[var(--border)] hidden sm:inline" aria-hidden="true">|</span>

              <div className="hidden sm:flex items-center gap-1.5 font-mono tabular-nums">
                <Zap className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <div className="w-12 h-1.5 rounded-full bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent)] transition-all duration-100"
                    style={{ width: `${boostEnergy}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-[var(--accent)]">{combo}x</span>
              </div>

              {policeChaseSec > 0 && (
                <>
                  <span className="text-[var(--border)]" aria-hidden="true">|</span>
                  <div
                    className={`flex items-center gap-1 font-mono tabular-nums font-bold ${
                      sirenFlashTick === 0 ? 'text-blue-500' : 'text-rose-500'
                    }`}
                  >
                    <Siren className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px]">
                      CHASE {policeChaseSec}s ({'★'.repeat(wantedStars)})
                    </span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Location-Based Dynamic Weather Layer Control */}
          <button
            type="button"
            onClick={cycleWeatherMode}
            title={`${activeWeather.detail} — Click to switch weather simulation`}
            aria-label={`Weather in ${neighborhood}: ${activeWeather.label}, ${activeWeather.tempC}°C. Click to cycle weather condition.`}
            className="min-h-[34px] px-2.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)]/95 hover:border-[var(--accent)] text-[var(--text)] backdrop-blur-md shadow-sm text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <WeatherIcon
              className={`w-3.5 h-3.5 shrink-0 ${
                activeWeather.condition === 'sunny'
                  ? 'text-amber-500'
                  : isRaining
                  ? 'text-sky-500'
                  : 'text-[var(--muted)]'
              }`}
            />
            <span className="tabular-nums">
              {activeWeather.label} · {activeWeather.tempC}°C
            </span>
          </button>
        </div>

        {/* Right Controls: Fit User+Courier + Play Game + Map Camera Controls */}
        <div className="pointer-events-auto flex items-start gap-2">
          {!isGameActive ? (
            <>
              <button
                type="button"
                onClick={handleFitUserAndCourier}
                aria-label="Auto zoom to fit your location and courier marker"
                title="Fit courier & your location on screen"
                className="min-h-[34px] px-2.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)]/95 hover:border-[var(--accent)] text-[var(--text)] backdrop-blur-md shadow-sm text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="hidden sm:inline">Fit Courier & You</span>
                <span className="sm:hidden">Fit Both</span>
              </button>

              <button
                type="button"
                onClick={() => resetAndStartGame('READY')}
                className="min-h-[34px] px-3 py-1.5 rounded-xl border border-[var(--accent)]/60 bg-[var(--card)]/95 hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] text-[var(--text)] backdrop-blur-md shadow-sm text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>Play Route Game</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGameFollowCam((c) => !c)}
                aria-label={gameFollowCam ? 'Show full map camera' : 'Follow rider camera'}
                title={gameFollowCam ? 'Full Map Cam' : 'Follow Rider Cam'}
                className={`w-8 h-8 rounded-lg border backdrop-blur-md flex items-center justify-center shadow-sm cursor-pointer transition-colors ${
                  gameFollowCam
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border)] bg-[var(--card)]/95 text-[var(--text)]'
                }`}
              >
                <Compass className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md flex items-center justify-center text-[var(--text)] shadow-sm cursor-pointer transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              {(gamePhase === 'PLAYING' || gamePhase === 'PAUSED') && (
                <button
                  type="button"
                  onClick={() =>
                    setGamePhase((p) => (p === 'PLAYING' ? 'PAUSED' : 'PLAYING'))
                  }
                  aria-label={gamePhase === 'PLAYING' ? 'Pause game' : 'Resume game'}
                  className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md flex items-center justify-center text-[var(--text)] shadow-sm cursor-pointer transition-colors"
                >
                  {gamePhase === 'PLAYING' ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={exitGameMode}
                aria-label="Exit route game"
                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)]/95 hover:border-[var(--accent)] text-xs font-semibold text-[var(--text)] shadow-sm cursor-pointer transition-colors whitespace-nowrap"
              >
                Live Map
              </button>
            </div>
          )}

          {!isGameActive && (
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.05, Number((z + 0.24).toFixed(2))))}
                aria-label="Zoom in map"
                className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md hover:border-[var(--accent)] flex items-center justify-center text-[var(--text)] shadow-sm cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => {
                    const next = Math.max(1, Number((z - 0.24).toFixed(2)));
                    if (next === 1) {
                      setFocusCourier(false);
                      setPan({ x: 0, y: 0 });
                    }
                    return next;
                  })
                }
                aria-label="Zoom out map"
                className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md hover:border-[var(--accent)] flex items-center justify-center text-[var(--text)] shadow-sm cursor-pointer transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedPin(null);
                  setPan({ x: 0, y: 0 });
                  setFocusCourier((prev) => {
                    const next = !prev;
                    if (next && zoom < 1.28) setZoom(1.32);
                    if (!next) setZoom(1);
                    return next;
                  });
                }}
                aria-label={focusCourier ? 'Show full delivery route' : 'Follow courier'}
                title={focusCourier ? 'Show full route' : 'Follow courier'}
                className={`w-8 h-8 rounded-lg border backdrop-blur-md flex items-center justify-center shadow-sm cursor-pointer transition-colors ${
                  focusCourier
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border)] bg-[var(--card)]/95 text-[var(--text)] hover:border-[var(--accent)]'
                }`}
              >
                <Compass className="w-4 h-4" />
              </button>
              {(zoom !== 1 || pan.x !== 0 || pan.y !== 0 || selectedPin !== null) && (
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label="Reset map framing"
                  title="Reset view"
                  className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md hover:border-[var(--accent)] flex items-center justify-center text-[var(--text)] shadow-sm cursor-pointer transition-colors"
                >
                  <LocateFixed className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* READY Overlay: 5 Route Selector (Ordering Spot -> Pickup Point) & Controls Guide */}
      {gamePhase === 'READY' && (
        <div className="absolute inset-0 z-10 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
          <div className="animate-stage-detail max-w-lg w-full rounded-2xl border border-[var(--border)] bg-[var(--card)]/97 p-4 sm:p-5 shadow-xl space-y-3 max-h-[92%] overflow-y-auto slim-scroll">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-[var(--accent)]">
                  Order Spot ({neighborhood}) → Pickup ({storeName})
                </p>
                <h3 className="text-base font-bold text-[var(--text)]">Express Rider Dash</h3>
              </div>
              {bestScore > 0 && (
                <span className="font-mono tabular-nums text-xs font-bold text-amber-500 shrink-0">
                  Best: {bestScore}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--muted)]">
                <span>Choose Route ({GAME_LAYOUTS.length} Nairobi corridors)</span>
                <span>{activeWeather.label} · {activeWeather.tempC}°C</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {GAME_LAYOUTS.map((layout) => {
                  const selected = layout.id === selectedLayoutId;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      onClick={() => resetAndStartGame('READY', layout.id)}
                      className={`text-left rounded-xl border px-2.5 py-2 cursor-pointer transition-colors ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text)]'
                          : 'border-[var(--border)] bg-[var(--surface)]/75 text-[var(--muted)] hover:border-[var(--accent)]/50 hover:text-[var(--text)]'
                      }`}
                    >
                      <p className="text-xs font-bold truncate">{layout.name}</p>
                      <p className="text-[10px] tabular-nums opacity-85 truncate">
                        {layout.difficulty} · {layout.distanceKm} km · {layout.trafficLights.length} signals
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/75 px-3 py-2 text-[11px] text-[var(--muted)] space-y-1">
              <p className="font-semibold text-[var(--text)]">
                Smart Traffic, Signal Crosswalks & Police Pursuit
              </p>
              <p className="leading-relaxed">
                Pedestrians wait at curbs and cross on green walk signals; traffic cars overtake around cones. Brake at Red Lights & stay under 50 km/h past Speed Lights!
              </p>
              <p className="font-mono text-[10px] text-[var(--text)]">
                A/D or ◀/▶: Lane · W/▲: Gas · S/▼: Brake · Space: Turbo
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={exitGameMode}
                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)] cursor-pointer"
              >
                Back to Map
              </button>
              <button
                type="button"
                onClick={() => resetAndStartGame('PLAYING')}
                className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Start Run</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {gamePhase === 'PAUSED' && (
        <div className="absolute inset-0 z-10 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="animate-stage-detail max-w-xs w-full rounded-2xl border border-[var(--border)] bg-[var(--card)]/96 p-5 shadow-xl space-y-4 text-center">
            <h3 className="text-base font-bold text-[var(--text)]">Run Paused</h3>
            <p className="text-xs text-[var(--muted)] tabular-nums">
              {activeGameLayout.name} · {score} PTS · {Math.round(gameProgress)}%
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => resetAndStartGame('READY')}
                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)] cursor-pointer"
              >
                Layouts
              </button>
              <button
                type="button"
                onClick={() => setGamePhase('PLAYING')}
                className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
              >
                Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {(gamePhase === 'VICTORY' || gamePhase === 'GAME_OVER') && (
        <div className="absolute inset-0 z-10 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="animate-stage-detail max-w-sm w-full rounded-2xl border border-[var(--border)] bg-[var(--card)]/96 p-5 shadow-xl space-y-4 text-center">
            <div
              className={`mx-auto w-11 h-11 rounded-xl flex items-center justify-center ${
                gamePhase === 'VICTORY'
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : 'bg-rose-500/15 text-rose-500'
              }`}
            >
              {gamePhase === 'VICTORY' ? (
                <Trophy className="w-6 h-6" />
              ) : (
                <ShieldAlert className="w-6 h-6" />
              )}
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[var(--text)]">
                {gamePhase === 'VICTORY'
                  ? `Reached Pickup at ${storeName}!`
                  : wantedStars > 0
                  ? 'Pulled Over by Traffic Police!'
                  : 'Parcel Bumped Out!'}
              </h3>
              <p className="text-xs text-[var(--muted)]">
                {gamePhase === 'VICTORY'
                  ? `${rankLabel} · ${activeGameLayout.name} · Shields ${shields}/3`
                  : `Reached ${Math.round(gameProgress)}% toward ${storeName}.`}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 font-mono tabular-nums text-xs">
              <div>
                <p className="text-[10px] text-[var(--muted)]">FINAL SCORE</p>
                <p className="text-base font-bold text-[var(--accent)]">{score}</p>
              </div>
              <div>
                <p className="text-[10px] text-[var(--muted)]">BEST RUN</p>
                <p className="text-base font-bold text-[var(--text)]">{bestScore}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => resetAndStartGame('READY')}
                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)] cursor-pointer whitespace-nowrap"
              >
                Change Route
              </button>
              <button
                type="button"
                onClick={() => resetAndStartGame('PLAYING')}
                className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Play Again</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Pin Inspector Popover (Telemetry Mode) */}
      {!isGameActive && selectedPin && (
        <div className="animate-stage-detail absolute bottom-16 left-3 z-10 rounded-xl border border-[var(--border)] bg-[var(--card)]/96 backdrop-blur-md p-3 shadow-md max-w-[260px]">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-semibold text-[var(--accent)]">
                {selectedPin === 'store'
                  ? 'Pickup Merchant'
                  : selectedPin === 'courier'
                  ? 'Live Rider Telemetry'
                  : 'Your Location'}
              </p>
              <p className="text-xs font-bold text-[var(--text)] truncate">
                {selectedPin === 'store'
                  ? storeName
                  : selectedPin === 'courier'
                  ? courierName
                  : `You · ${neighborhood}`}
              </p>
              <p className="text-[11px] text-[var(--muted)] tabular-nums">
                {selectedPin === 'store'
                  ? 'Argwings Kodhek Rd · Verified handoff zone'
                  : selectedPin === 'courier'
                  ? `${remainingKm} km away · ${Math.round(smoothProgress)}% route covered`
                  : fulfillmentType === 'pickup'
                  ? 'Counter pickup selected'
                  : `Arrival in ~${etaMinutes} min · ${activeWeather.label}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPin(null)}
              aria-label="Close pin info"
              className="w-6 h-6 rounded-md text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Drag Hint (Telemetry Mode) */}
      {!isGameActive && !selectedPin && (
        <div className="pointer-events-none absolute bottom-16 right-3 z-10 hidden sm:flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)]/85 backdrop-blur-sm px-2.5 py-1 text-[10px] font-medium text-[var(--muted)]">
          <Navigation className="w-3 h-3 text-[var(--accent)]" />
          <span>Drag map or tap pins</span>
        </div>
      )}

      {/* High-Detail Nairobi Street Map + Dynamic Weather + Signal Crosswalks + Smart NPCs */}
      <svg
        ref={svgRef}
        viewBox="0 0 640 340"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        data-no-pop="true"
        className={`w-full block touch-pan-y ${
          isGameActive
            ? 'h-80 sm:h-[380px] cursor-crosshair'
            : isDragging
            ? 'h-72 sm:h-80 cursor-grabbing'
            : 'h-72 sm:h-80 cursor-grab'
        }`}
        role="img"
        aria-label={`Interactive delivery route map between ${storeName} and ${neighborhood}`}
      >
        <defs>
          <linearGradient id="comerRouteGlow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF964F" />
            <stop offset="50%" stopColor="#FF6B00" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
          <linearGradient id="comerSunBeam" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="comerLampGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="comerHeadlight" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#FEF9C3" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
          </linearGradient>
          <filter id="routeGlowFilter" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="3" floodColor="#EA580C" floodOpacity="0.32" />
          </filter>
          <filter id="pinShadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000000" floodOpacity="0.22" />
          </filter>
          <filter id="labelShadow" x="-15%" y="-20%" width="130%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.14" />
          </filter>
        </defs>

        <g
          style={{
            transform: svgTransform,
            transformOrigin: '0 0',
            transition:
              isDragging || isGameActive
                ? 'none'
                : 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Base Map Canvas */}
          <rect x="-240" y="-140" width="1120" height="620" fill="var(--map-terrain)" />

          {/* Nairobi Arboretum & Parklands */}
          <path
            d="M 218 258 Q 278 228 344 264 L 386 346 L 196 346 Z"
            fill="var(--map-park)"
          />
          <path
            d="M 416 -24 L 620 -24 L 560 64 Q 478 82 406 42 Z"
            fill="var(--map-park)"
          />
          <path
            d="M -40 -20 L 128 -20 L 116 64 Q 52 92 -40 70 Z"
            fill="var(--map-park)"
          />

          {/* Layered Tree Canopies & Park Trails */}
          <path
            d="M 244 334 Q 285 282 342 324"
            fill="none"
            stroke="var(--map-block-edge)"
            strokeWidth="2.4"
            strokeDasharray="3 3"
          />
          <g opacity="0.9">
            {[
              { x: 272, y: 286, r: 14 },
              { x: 294, y: 296, r: 11 },
              { x: 318, y: 282, r: 13 },
              { x: 486, y: 26, r: 15 },
              { x: 514, y: 34, r: 12 },
              { x: 44, y: 34, r: 14 },
              { x: 164, y: 178, r: 9 },
              { x: 358, y: 214, r: 8.5 },
              { x: 544, y: 178, r: 10 },
            ].map((tree, idx) => (
              <g key={`tree-${idx}`} transform={`translate(${tree.x}, ${tree.y})`}>
                <circle cx="2" cy="3" r={tree.r} fill="rgba(0,0,0,0.08)" />
                <circle r={tree.r} fill="var(--map-park-canopy)" />
                <circle cx={-tree.r * 0.22} cy={-tree.r * 0.22} r={tree.r * 0.56} fill="var(--map-park)" opacity="0.65" />
              </g>
            ))}
          </g>

          {/* Gentle Nairobi Stream Curve with Shimmer */}
          <path
            d="M -60 108 Q 52 138 148 92 T 376 74 T 690 96"
            fill="none"
            stroke="var(--map-water)"
            strokeWidth="12"
            strokeLinecap="round"
            opacity={isRaining ? 0.9 : 0.72}
          />
          <path
            d="M -50 108 Q 52 138 148 92 T 376 74 T 680 96"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.22"
            strokeWidth="2"
            strokeDasharray="10 14"
            strokeLinecap="round"
          />

          {/* Detailed Architectural City Blocks with Rooftops & Warm Windows */}
          {[
            { x: 40, y: 138, w: 96, h: 66 },
            { x: 148, y: 42, w: 102, h: 62 },
            { x: 306, y: 34, w: 84, h: 44 },
            { x: 310, y: 132, w: 124, h: 66 },
            { x: 492, y: 106, w: 92, h: 58 },
            { x: 498, y: 216, w: 104, h: 66 },
            { x: 52, y: 274, w: 108, h: 48 },
            { x: 394, y: 256, w: 82, h: 58 },
          ].map((blk, i) => (
            <g key={`blk-${i}`}>
              <rect
                x={blk.x + 2}
                y={blk.y + 3}
                width={blk.w}
                height={blk.h}
                rx="7"
                fill="rgba(0,0,0,0.07)"
              />
              <rect
                x={blk.x}
                y={blk.y}
                width={blk.w}
                height={blk.h}
                rx="7"
                fill="var(--map-block)"
                stroke="var(--map-block-edge)"
                strokeWidth="0.9"
              />
              {/* Inner Roof Terrace & AC/Skylight detail */}
              <rect
                x={blk.x + 8}
                y={blk.y + 8}
                width={blk.w - 16}
                height={blk.h - 16}
                rx="4"
                fill="var(--map-terrain)"
                opacity="0.45"
              />
              <rect
                x={blk.x + 14}
                y={blk.y + 13}
                width="14"
                height="9"
                rx="2"
                fill={isRaining ? '#FDE68A' : 'var(--map-block-edge)'}
                fillOpacity={isRaining ? 0.48 : 0.75}
              />
              <rect
                x={blk.x + blk.w - 30}
                y={blk.y + blk.h - 22}
                width="16"
                height="9"
                rx="2"
                fill={isRaining ? '#FBBF24' : 'var(--map-block-edge)'}
                fillOpacity={isRaining ? 0.36 : 0.7}
              />
            </g>
          ))}

          {/* Ambient Secondary City Roads */}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <g stroke="var(--map-road-casing)" strokeWidth={isGameActive ? 14 : 9}>
              <path d="M -40 122 L 266 122" />
              <path d="M 142 -20 L 142 356" />
              <path d="M 294 128 L 294 356" />
              <path d="M 392 106 L 392 356" />
              <path d="M 484 0 L 484 356" />
              <path d="M -40 208 L 194 208" />
              <path d="M 476 206 L 680 264" />
            </g>
            <g stroke="var(--map-road-core)" strokeWidth={isGameActive ? 10 : 6.2}>
              <path d="M -40 122 L 266 122" />
              <path d="M 142 -20 L 142 356" />
              <path d="M 294 128 L 294 356" />
              <path d="M 392 106 L 392 356" />
              <path d="M 484 0 L 484 356" />
              <path d="M -40 208 L 194 208" />
              <path d="M 476 206 L 680 264" />
            </g>
          </g>

          {/* Telemetry Mode Major Roads + Kilimani Roundabout */}
          {!isGameActive && (
            <>
              <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                <g stroke="var(--map-road-major-casing)" strokeWidth="17">
                  <path d="M -40 264 L 176 232 Q 190 229 194 217" />
                  <path d="M 234 216 L 478 242 L 690 268" />
                  <path d="M 156 360 L 204 228" />
                  <path d="M 231 196 L 284 128 Q 302 106 334 106 L 424 106 Q 466 106 520 84 L 690 42" />
                  <path d="M 294 -30 L 284 128" />
                  <path d="M 424 106 Q 452 106 466 132 L 486 176 Q 498 202 524 198 L 690 164" />
                  <circle cx="214" cy="209" r="22" />
                </g>

                <g stroke="var(--map-road-major-core)" strokeWidth="13">
                  <path d="M -40 264 L 176 232 Q 190 229 194 217" />
                  <path d="M 234 216 L 478 242 L 690 268" />
                  <path d="M 156 360 L 204 228" />
                  <path d="M 231 196 L 284 128 Q 302 106 334 106 L 424 106 Q 466 106 520 84 L 690 42" />
                  <path d="M 294 -30 L 284 128" />
                  <path d="M 424 106 Q 452 106 466 132 L 486 176 Q 498 202 524 198 L 690 164" />
                  <circle cx="214" cy="209" r="22" />
                </g>

                <g
                  stroke="var(--map-road-median)"
                  strokeWidth="1.2"
                  strokeDasharray="6 7"
                  opacity="0.85"
                >
                  <path d="M -40 264 L 176 232" />
                  <path d="M 234 216 L 478 242 L 690 268" />
                  <path d="M 236 189 L 284 128 Q 302 106 334 106 L 424 106" />
                  <path d="M 294 -30 L 284 128" />
                </g>
              </g>

              <circle
                cx="214"
                cy="209"
                r="11.5"
                fill="var(--map-park)"
                stroke="var(--map-road-major-casing)"
                strokeWidth="1.4"
              />
              <circle cx="214" cy="209" r="4.5" fill="var(--map-park-canopy)" />
            </>
          )}

          {/* Clean Street & District Labels */}
          <g
            className="fill-[var(--muted)] text-[9.5px] font-semibold tracking-tight"
            style={{
              paintOrder: 'stroke',
              stroke: 'var(--map-terrain)',
              strokeWidth: '3.2px',
              strokeLinejoin: 'round',
            }}
          >
            <text x="66" y="259" transform="rotate(-9 66 259)">
              Argwings Kodhek Rd
            </text>
            <text x="336" y="96">Ring Rd Kilimani</text>
            <text x="338" y="170">Kileleshwa</text>
            <text x="514" y="140">{neighborhood}</text>
          </g>

          {/* GAME WIDE MULTI-LAYER ROADWAY OR TELEMETRY CORRIDOR */}
          {isGameActive ? (
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              {/* Outer Pedestrian Sidewalk Aprons */}
              <path d={activePathD} stroke="var(--map-block)" strokeWidth="58" />
              {/* Sidewalk Curb Gutter Edge */}
              <path d={activePathD} stroke="var(--map-road-major-casing)" strokeWidth="44" />
              {/* Wide Dark Asphalt Corridor (darker wet sheen during rain) */}
              <path
                d={activePathD}
                stroke={isRaining ? '#1E2229' : '#2C2927'}
                strokeWidth="38"
              />
              {/* Wet Asphalt Specular Reflection in Rain */}
              {isRaining && (
                <path
                  d={activePathD}
                  stroke="#93C5FD"
                  strokeOpacity="0.14"
                  strokeWidth="22"
                  strokeDasharray="18 24"
                />
              )}

              {/* Crisp White Road Shoulder Lines */}
              {roadDetails.leftEdgeD && (
                <path
                  d={roadDetails.leftEdgeD}
                  stroke="#F8FAFC"
                  strokeOpacity="0.65"
                  strokeWidth="1.2"
                />
              )}
              {roadDetails.rightEdgeD && (
                <path
                  d={roadDetails.rightEdgeD}
                  stroke="#F8FAFC"
                  strokeOpacity="0.65"
                  strokeWidth="1.2"
                />
              )}
              {/* 3-Lane Dashed Dividers */}
              {roadDetails.leftDividerD && (
                <path
                  d={roadDetails.leftDividerD}
                  stroke="#FDE68A"
                  strokeOpacity="0.72"
                  strokeWidth="1.15"
                  strokeDasharray="6 6"
                />
              )}
              {roadDetails.rightDividerD && (
                <path
                  d={roadDetails.rightDividerD}
                  stroke="#FDE68A"
                  strokeOpacity="0.72"
                  strokeWidth="1.15"
                  strokeDasharray="6 6"
                />
              )}

              {/* Directional Road Chevrons */}
              {roadDetails.laneArrows.map((arr, idx) => (
                <g
                  key={`arr-${idx}`}
                  transform={`translate(${arr.x}, ${arr.y}) rotate(${arr.angle})`}
                  opacity="0.28"
                >
                  <path
                    d="M -3 -4 L 2 0 L -3 4"
                    stroke="#FFFFFF"
                    strokeWidth="1.6"
                    fill="none"
                  />
                </g>
              ))}
            </g>
          ) : (
            <>
              <path
                d={activePathD}
                fill="none"
                stroke="color-mix(in srgb, var(--accent) 16%, transparent)"
                strokeWidth="15"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={activePathD}
                fill="none"
                stroke={isRaining ? '#3B4252' : 'var(--map-road-core)'}
                strokeWidth="11.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {isRaining && (
                <path
                  d={activePathD}
                  fill="none"
                  stroke="#93C5FD"
                  strokeOpacity="0.18"
                  strokeWidth="5"
                  strokeDasharray="12 18"
                  strokeLinecap="round"
                />
              )}
            </>
          )}

          {/* Animated Signal-Synced Pedestrian Crosswalks (Both Telemetry & Game Mode) */}
          {activeCrosswalks.map((cw) => {
            const pairedLight = activeLights.find((l) => l.id === cw.lightId);
            return <CrosswalkVisual key={cw.id} cw={cw} light={pairedLight} />;
          })}

          {/* Upcoming Route Path Ref (Always Mounted) */}
          <path
            ref={pathRef}
            d={activePathD}
            fill="none"
            stroke={
              isGameActive
                ? 'rgba(255, 115, 29, 0.24)'
                : 'color-mix(in srgb, var(--accent) 34%, var(--muted))'
            }
            strokeWidth={isGameActive ? 2.4 : 4.5}
            strokeDasharray="6 10"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="comer-route-dash-flow"
          />

          {/* Completed COMER Route Glow */}
          <path
            d={activePathD}
            fill="none"
            stroke="url(#comerRouteGlow)"
            strokeWidth={isGameActive ? 3.2 : 5.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={routeMetrics.totalLength}
            strokeDashoffset={completedDashOffset}
            filter={isGameActive ? undefined : 'url(#routeGlowFilter)'}
          />
          {!isGameActive && (
            <path
              d={activePathD}
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.28"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={routeMetrics.totalLength}
              strokeDashoffset={completedDashOffset}
            />
          )}

          {/* Roadside Streetlamps (Glow warm amber in rain/overcast) */}
          {activeLamps.map((lamp, idx) => (
            <g key={`lamp-${idx}`} transform={`translate(${lamp.x}, ${lamp.y})`}>
              {(isRaining || activeWeather.condition === 'partly_cloudy') && (
                <circle r="16" fill="url(#comerLampGlow)" />
              )}
              <circle r="2.2" fill="#475569" stroke="#FFFFFF" strokeWidth="0.6" />
              <circle
                r="1.3"
                fill={isRaining ? '#FDE047' : '#F8FAFC'}
              />
            </g>
          ))}

          {/* GAME ENTITIES: Coins, Turbo Orbs, and High-Visibility Cones */}
          {isGameActive &&
            courseEntities.map((ent) => {
              if (ent.collected) return null;
              if (ent.kind === 'coin') {
                return (
                  <g key={ent.id} transform={`translate(${ent.x}, ${ent.y})`}>
                    <circle r="6" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.5" />
                    <circle r="2.2" fill="#FFFBEB" />
                  </g>
                );
              }
              if (ent.kind === 'boost') {
                return (
                  <g key={ent.id} transform={`translate(${ent.x}, ${ent.y})`}>
                    <circle r="9" fill="#FF6B00" opacity="0.28" className="comer-courier-radar" />
                    <circle r="6.8" fill="#EA580C" stroke="#FFFFFF" strokeWidth="1.6" />
                    <polygon points="1,-4 -3,0.5 0,0.5 -1,4 3,-0.5 0,-0.5" fill="#FEF08A" />
                  </g>
                );
              }
              return (
                <g key={ent.id} transform={`translate(${ent.x}, ${ent.y})`}>
                  <circle r="9.5" fill="#EF4444" opacity="0.25" />
                  <rect
                    x="-6.5"
                    y="2.8"
                    width="13"
                    height="3.5"
                    rx="1.2"
                    fill="#111827"
                    stroke="#FFFFFF"
                    strokeWidth="0.9"
                  />
                  <polygon
                    points="0,-8.5 5.8,4 -5.8,4"
                    fill="#FF5500"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <line x1="-3.3" y1="-0.8" x2="3.3" y2="-0.8" stroke="#FFFFFF" strokeWidth="1.8" />
                  <line x1="-2.1" y1="-4" x2="2.1" y2="-4" stroke="#FFFFFF" strokeWidth="1.5" />
                </g>
              );
            })}

          {/* GAME SPEED LIGHTS */}
          {isGameActive &&
            speedLights.map((sl) => (
              <g key={sl.id}>
                <g transform={`translate(${sl.x}, ${sl.y}) rotate(${sl.angle})`}>
                  <line
                    x1="0"
                    y1="-17"
                    x2="0"
                    y2="17"
                    stroke={sl.flashing ? '#FACC15' : '#38BDF8'}
                    strokeWidth="1.6"
                    strokeDasharray="3 3"
                    opacity="0.7"
                  />
                </g>
                <g transform={`translate(${sl.poleX}, ${sl.poleY})`}>
                  <circle
                    r="8.5"
                    fill={sl.flashing ? '#F59E0B' : '#0F172A'}
                    stroke="#FFFFFF"
                    strokeWidth="1.8"
                  />
                  <text
                    textAnchor="middle"
                    y="2.8"
                    className="fill-white text-[7.5px] font-extrabold font-mono"
                  >
                    {sl.limitKmh}
                  </text>
                </g>
              </g>
            ))}

          {/* TRAFFIC LIGHT SIGNALS (Telemetry & Game Mode) */}
          {activeLights.map((tl) => {
            const glowColor =
              tl.state === 'red'
                ? '#EF4444'
                : tl.state === 'amber'
                ? '#F59E0B'
                : '#10B981';
            const sc = isGameActive ? 1 : 0.78;
            return (
              <g key={tl.id} transform={`translate(${tl.signalX}, ${tl.signalY}) scale(${sc})`}>
                <circle r="11" fill={glowColor} opacity="0.24" />
                <rect
                  x="-5.5"
                  y="-12"
                  width="11"
                  height="24"
                  rx="3.5"
                  fill="#111827"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
                <circle cx="0" cy="-6.5" r="2.7" fill={tl.state === 'red' ? '#EF4444' : '#374151'} />
                <circle cx="0" cy="0" r="2.7" fill={tl.state === 'amber' ? '#F59E0B' : '#374151'} />
                <circle cx="0" cy="6.5" r="2.7" fill={tl.state === 'green' ? '#10B981' : '#374151'} />
              </g>
            );
          })}

          {/* REALISTIC ARTICULATED PEDESTRIANS (Crosswalk & Sidewalk) */}
          {activePeds.map((ped) => (
            <PedestrianSprite key={ped.id} ped={ped} />
          ))}

          {/* TRAFFIC CARS (With Headlight Cones, Mirrors, Brake Lights & Lane Blinkers) */}
          {activeCars.map((car) => {
            const pal = carPalette(car.style);
            const carLength = car.style === 'matatu' || car.style === 'van' ? 18 : 15;
            const carWidth = car.style === 'matatu' ? 9.5 : 8.5;
            const sc = isGameActive ? 1 : 0.72;
            return (
              <g
                key={car.id}
                transform={`translate(${car.x}, ${car.y}) rotate(${car.angle}) scale(${sc})`}
              >
                {/* Headlight beams in rain/storm */}
                {isRaining && (
                  <polygon
                    points={`${carLength / 2},-3 ${carLength / 2 + 22},-9 ${carLength / 2 + 22},9 ${carLength / 2},3`}
                    fill="url(#comerHeadlight)"
                  />
                )}
                {/* Soft chassis drop shadow */}
                <rect
                  x={-carLength / 2 + 1}
                  y={-carWidth / 2 + 1.4}
                  width={carLength}
                  height={carWidth}
                  rx="2.6"
                  fill="rgba(0,0,0,0.22)"
                />
                {/* Side mirrors */}
                <rect x={carLength * 0.14} y={-carWidth / 2 - 1.2} width="1.8" height="1.3" rx="0.4" fill="#111827" />
                <rect x={carLength * 0.14} y={carWidth / 2 - 0.1} width="1.8" height="1.3" rx="0.4" fill="#111827" />

                <rect
                  x={-carLength / 2}
                  y={-carWidth / 2}
                  width={carLength}
                  height={carWidth}
                  rx="2.6"
                  fill={pal.body}
                  stroke="#111827"
                  strokeWidth="0.9"
                />
                {pal.stripe && (
                  <line
                    x1={-carLength / 2 + 2}
                    y1="0"
                    x2={carLength / 2 - 2}
                    y2="0"
                    stroke={pal.stripe}
                    strokeWidth="1.4"
                  />
                )}
                {/* Cabin roof & windshields */}
                <rect
                  x={-carLength * 0.18}
                  y={-carWidth * 0.34}
                  width={carLength * 0.45}
                  height={carWidth * 0.68}
                  rx="1.5"
                  fill={pal.roof}
                />
                <rect
                  x={carLength * 0.18}
                  y={-carWidth * 0.32}
                  width="2.6"
                  height={carWidth * 0.64}
                  rx="0.8"
                  fill="#1E293B"
                />
                <rect
                  x={-carLength * 0.32}
                  y={-carWidth * 0.28}
                  width="1.9"
                  height={carWidth * 0.56}
                  rx="0.6"
                  fill="#1E293B"
                />
                {car.style === 'taxi' && (
                  <rect x="-1" y="-1.6" width="2.4" height="3.2" rx="0.6" fill="#FFFFFF" stroke="#111827" strokeWidth="0.4" />
                )}
                {/* Headlights */}
                <circle cx={carLength / 2 - 0.8} cy={-carWidth * 0.28} r="1.1" fill="#FEF08A" />
                <circle cx={carLength / 2 - 0.8} cy={carWidth * 0.28} r="1.1" fill="#FEF08A" />
                {/* Rear Brake / Taillights (Brighten & glow when car brakes!) */}
                <circle
                  cx={-carLength / 2 + 0.8}
                  cy={-carWidth * 0.28}
                  r={car.isBraking ? 1.8 : 1.0}
                  fill={car.isBraking ? '#FF1F1F' : '#DC2626'}
                />
                <circle
                  cx={-carLength / 2 + 0.8}
                  cy={carWidth * 0.28}
                  r={car.isBraking ? 1.8 : 1.0}
                  fill={car.isBraking ? '#FF1F1F' : '#DC2626'}
                />
                {/* Active Lane Change Turn Indicator Blinker */}
                {car.turnSignal !== 0 && blinkOn && (
                  <>
                    <circle
                      cx={carLength / 2 - 0.8}
                      cy={car.turnSignal * carWidth * 0.44}
                      r="1.6"
                      fill="#F59E0B"
                    />
                    <circle
                      cx={-carLength / 2 + 0.8}
                      cy={car.turnSignal * carWidth * 0.44}
                      r="1.6"
                      fill="#F59E0B"
                    />
                  </>
                )}
              </g>
            );
          })}

          {/* GAME POLICE PURSUIT INTERCEPTORS */}
          {isGameActive &&
            policeCars.map((cop) => (
              <g
                key={cop.id}
                transform={`translate(${cop.x}, ${cop.y}) rotate(${cop.angle})`}
              >
                {isRaining && (
                  <polygon
                    points="9,-3 32,-10 32,10 9,3"
                    fill="url(#comerHeadlight)"
                  />
                )}
                <circle
                  r="14"
                  fill={sirenFlashTick === 0 ? '#3B82F6' : '#EF4444'}
                  opacity="0.24"
                />
                <rect
                  x="-9"
                  y="-5"
                  width="18"
                  height="10"
                  rx="2.8"
                  fill="#0F172A"
                  stroke="#FFFFFF"
                  strokeWidth="1.1"
                />
                <rect x="-2.5" y="-4.6" width="6.5" height="9.2" rx="1" fill="#F8FAFC" />
                <rect
                  x="-1.2"
                  y="-3.8"
                  width="2.4"
                  height="3.8"
                  rx="0.6"
                  fill={sirenFlashTick === 0 ? '#EF4444' : '#3B82F6'}
                />
                <rect
                  x="-1.2"
                  y="0"
                  width="2.4"
                  height="3.8"
                  rx="0.6"
                  fill={sirenFlashTick === 0 ? '#3B82F6' : '#EF4444'}
                />
                <circle cx="8.2" cy="-2.8" r="1.2" fill="#E0F2FE" />
                <circle cx="8.2" cy="2.8" r="1.2" fill="#E0F2FE" />
              </g>
            ))}

          {/* Origin Marker: Store (Telemetry) OR Ordering Spot (Game) */}
          <g
            data-map-pin="true"
            onClick={(e) => {
              e.stopPropagation();
              handleInspectPin('store');
            }}
            transform={`translate(${activeStartPoint.x}, ${activeStartPoint.y})`}
            className={isGameActive ? 'pointer-events-none' : 'cursor-pointer'}
          >
            <circle
              r={selectedPin === 'store' ? 21 : 17}
              fill="var(--card)"
              stroke="var(--accent)"
              strokeWidth="3"
              filter="url(#pinShadow)"
            />
            <circle r="6" fill="var(--accent)" />
            <g transform="translate(0, 30)" filter="url(#labelShadow)">
              <rect
                x="-66"
                y="-11"
                width="132"
                height="21"
                rx="7"
                fill="var(--card)"
                stroke={selectedPin === 'store' ? 'var(--accent)' : 'var(--border)'}
                strokeWidth="1"
              />
              <text
                textAnchor="middle"
                y="2.5"
                className="fill-[var(--text)] text-[10px] font-bold"
              >
                {isGameActive
                  ? `Order · ${neighborhood}`
                  : storeName.length > 18
                  ? `${storeName.slice(0, 17)}…`
                  : storeName}
              </text>
            </g>
          </g>

          {/* Destination Marker: User Dropoff (Telemetry) OR Store Pickup Point (Game) */}
          <g
            data-map-pin="true"
            onClick={(e) => {
              e.stopPropagation();
              handleInspectPin('destination');
            }}
            transform={`translate(${activeEndPoint.x}, ${activeEndPoint.y})`}
            className={isGameActive ? 'pointer-events-none' : 'cursor-pointer'}
          >
            {isGameActive && (
              <circle
                r="24"
                fill="none"
                stroke="#10B981"
                strokeWidth="2.2"
                strokeDasharray="5 4"
              />
            )}
            <circle
              r="25"
              fill="var(--accent)"
              opacity="0.16"
              className={activeProgress >= 85 ? 'comer-courier-radar' : ''}
            />
            <circle
              r={selectedPin === 'destination' ? 16 : 14}
              fill={isGameActive ? '#10B981' : 'var(--accent)'}
              stroke="#ffffff"
              strokeWidth="3"
              filter="url(#pinShadow)"
            />
            <circle r="4.5" fill="#ffffff" />
            <g transform="translate(0, 29)" filter="url(#labelShadow)">
              <rect x="-58" y="-11" width="116" height="21" rx="7" fill="var(--text)" />
              <text
                textAnchor="middle"
                y="2.5"
                className="fill-[var(--bg)] text-[10px] font-bold"
              >
                {isGameActive
                  ? `Pickup · ${storeName.length > 10 ? `${storeName.slice(0, 9)}…` : storeName}`
                  : `You · ${neighborhood}`}
              </text>
            </g>
          </g>

          {/* Celebratory Confetti Dots on Delivery Game Victory */}
          {gamePhase === 'VICTORY' &&
            confetti.map((dot) => (
              <circle
                key={dot.id}
                cx={activeEndPoint.x + dot.dx}
                cy={activeEndPoint.y + dot.dy}
                r={dot.size}
                fill={dot.color}
                opacity="0.92"
              />
            ))}

          {/* Live Moving Courier / Detailed Top-Down Express Scooter Marker */}
          <g
            data-map-pin="true"
            onClick={(e) => {
              e.stopPropagation();
              handleInspectPin('courier');
            }}
            transform={`translate(${routeMetrics.x}, ${routeMetrics.y})`}
            className={isGameActive ? 'pointer-events-none' : 'cursor-pointer'}
          >
            {isRaining && (
              <g transform={`rotate(${routeMetrics.angle})`}>
                <polygon points="8,-2.5 34,-11 34,11 8,2.5" fill="url(#comerHeadlight)" />
              </g>
            )}
            {isGameActive && isBoosting && (
              <g transform={`rotate(${routeMetrics.angle})`}>
                <polygon points="-13,0 -30,-6.5 -23,0 -30,6.5" fill="#FBBF24" opacity="0.95" />
              </g>
            )}
            {isGameActive && isBraking && (
              <g transform={`rotate(${routeMetrics.angle})`}>
                <circle cx="-11" cy="-5" r="2.8" fill="#EF4444" />
                <circle cx="-11" cy="5" r="2.8" fill="#EF4444" />
              </g>
            )}
            <circle
              r={isGameActive ? 16 : 22}
              fill="var(--accent)"
              opacity={isMoving ? 0.28 : 0.16}
              className="comer-courier-radar"
            />
            {isGameActive ? (
              <g transform={`rotate(${routeMetrics.angle})`}>
                {/* Scooter body & tires */}
                <rect x="-10" y="-2.2" width="20" height="4.4" rx="2.2" fill="#0F172A" />
                {/* Handlebars */}
                <line x1="4.5" y1="-5.2" x2="4.5" y2="5.2" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" />
                {/* Insulated COMER Express Delivery Box */}
                <rect
                  x="-9.5"
                  y="-4.2"
                  width="6.5"
                  height="8.4"
                  rx="1.6"
                  fill={hitFlash ? '#EF4444' : '#FF6B00'}
                  stroke="#FFFFFF"
                  strokeWidth="1.1"
                />
                {/* Rider shoulders & COMER orange helmet */}
                <ellipse cx="0.5" cy="0" rx="2.6" ry="3.8" fill="#1E293B" />
                <circle
                  cx="1.8"
                  cy="0"
                  r="3.2"
                  fill={hitFlash ? '#EF4444' : '#EA580C'}
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
                <circle cx="8.6" cy="0" r="1.4" fill="#FEF08A" />
              </g>
            ) : (
              <>
                <g transform={`rotate(${routeMetrics.angle})`}>
                  <polygon points="24,0 11,-7 11,7" fill="var(--accent)" opacity="0.92" />
                </g>
                <circle
                  r={selectedPin === 'courier' ? 18 : 15.5}
                  fill={hitFlash ? '#EF4444' : 'var(--accent)'}
                  stroke="#ffffff"
                  strokeWidth="3"
                  filter="url(#pinShadow)"
                />
                <g transform="translate(-7.5, -7.5)">
                  <path
                    d="M3.5 11.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm7 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5.5 9.5h3l1.5-4h-3M9 3.5h2l1 2"
                    stroke="#ffffff"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </g>
              </>
            )}
          </g>

          {/* Floating Game Score & Violation Popups */}
          {popups.map((pop) => (
            <text
              key={pop.id}
              x={pop.x}
              y={pop.y}
              textAnchor="middle"
              className="text-[11px] font-extrabold font-mono"
              fill={
                pop.tone === 'gold'
                  ? '#F59E0B'
                  : pop.tone === 'danger'
                  ? '#EF4444'
                  : pop.tone === 'police'
                  ? '#38BDF8'
                  : 'var(--accent)'
              }
              style={{
                paintOrder: 'stroke',
                stroke: 'var(--card)',
                strokeWidth: '3.2px',
              }}
            >
              {pop.text}
            </text>
          ))}
        </g>

        {/* DYNAMIC LOCATION-BASED WEATHER LAYER (Viewport Overlay inside SVG) */}
        <g className="pointer-events-none">
          {/* Sunny Golden Afternoon Sunbeams */}
          {activeWeather.condition === 'sunny' && (
            <g className="comer-sunbeam-shimmer">
              <polygon points="-20,0 140,0 320,340 160,340" fill="url(#comerSunBeam)" />
              <polygon points="220,0 370,0 560,340 410,340" fill="url(#comerSunBeam)" />
            </g>
          )}

          {/* Partly Cloudy Drifting Shadows & Cloud Wisps */}
          {(activeWeather.condition === 'partly_cloudy' || isRaining) && (
            <g
              className="comer-cloud-drift"
              opacity={activeWeather.condition === 'storm' ? 0.34 : isRaining ? 0.24 : 0.16}
            >
              <ellipse cx="140" cy="78" rx="88" ry="34" fill="#64748B" />
              <ellipse cx="470" cy="215" rx="110" ry="42" fill="#475569" />
              <ellipse cx="320" cy="48" rx="74" ry="26" fill="#64748B" />
            </g>
          )}

          {/* Overcast / Storm Cool Atmospheric Veil */}
          {isRaining && (
            <rect
              x="0"
              y="0"
              width="640"
              height="340"
              fill="#0F172A"
              opacity={activeWeather.condition === 'storm' ? 0.18 : 0.09}
            />
          )}

          {/* Animated Falling Rain Streaks */}
          {isRaining && (
            <g stroke="#93C5FD" strokeLinecap="round">
              {RAIN_DROPS.map((drop, i) => (
                <line
                  key={`rain-${i}`}
                  x1={drop.x}
                  y1={drop.y}
                  x2={drop.x - (activeWeather.condition === 'storm' ? 11 : 7)}
                  y2={drop.y + (activeWeather.condition === 'storm' ? 22 : 15)}
                  strokeWidth={activeWeather.condition === 'storm' ? 1.5 : 1.15}
                  className="comer-rain-fall"
                  style={{ animationDelay: drop.d }}
                />
              ))}
              {activeWeather.condition === 'storm' &&
                RAIN_DROPS.map((drop, i) => (
                  <line
                    key={`rain2-${i}`}
                    x1={(drop.x + 35) % 630}
                    y1={(drop.y + 52) % 310}
                    x2={(drop.x + 35) % 630 - 11}
                    y2={(drop.y + 52) % 310 + 22}
                    strokeWidth="1.35"
                    className="comer-rain-fall"
                    style={{ animationDelay: `${0.12 + i * 0.05}s` }}
                  />
                ))}
            </g>
          )}
        </g>
      </svg>

      {/* Bottom Interactive Arcade Controls (Game Mode) OR Courier Info Bar (Telemetry Mode) */}
      {isGameActive ? (
        <div className="px-3.5 py-2.5 border-t border-[var(--border)] bg-[var(--card)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => steerLane(-1)}
              disabled={gamePhase !== 'PLAYING' || targetLane === -1}
              aria-label="Steer left lane"
              className="min-h-[42px] px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Left</span>
            </button>
            <button
              type="button"
              onClick={() => steerLane(1)}
              disabled={gamePhase !== 'PLAYING' || targetLane === 1}
              aria-label="Steer right lane"
              className="min-h-[42px] px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <span>Right</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
            <div className="hidden md:block text-right font-mono tabular-nums pr-1">
              <p className="text-[10px] text-[var(--muted)]">
                {Math.round(gameProgress)}% · {remainingKm} km
              </p>
              <p
                className={`text-xs font-bold ${
                  speedKmh > 50 ? 'text-amber-500' : 'text-[var(--text)]'
                }`}
              >
                {speedKmh} km/h
              </p>
            </div>

            <button
              type="button"
              onPointerDown={() => setBrakeControl(true)}
              onPointerUp={() => setBrakeControl(false)}
              onPointerLeave={() => setBrakeControl(false)}
              onPointerCancel={() => setBrakeControl(false)}
              disabled={gamePhase !== 'PLAYING'}
              aria-label="Hold to brake for red lights"
              className={`min-h-[42px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-45 whitespace-nowrap ${
                isBraking
                  ? 'border-rose-500 bg-rose-500 text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-rose-500/60'
              }`}
            >
              <OctagonAlert className="w-3.5 h-3.5" />
              <span>Brake</span>
            </button>

            <button
              type="button"
              onPointerDown={() => setGasControl(true)}
              onPointerUp={() => setGasControl(false)}
              onPointerLeave={() => setGasControl(false)}
              onPointerCancel={() => setGasControl(false)}
              disabled={gamePhase !== 'PLAYING'}
              aria-label="Hold to accelerate"
              className={`min-h-[42px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-45 whitespace-nowrap ${
                isGasPressed
                  ? 'border-emerald-500 bg-emerald-500 text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-emerald-500/60'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 hidden" />
              <Navigation className="w-3.5 h-3.5" />
              <span>Gas</span>
            </button>

            <button
              type="button"
              onPointerDown={() => setTurboBoost(true)}
              onPointerUp={() => setTurboBoost(false)}
              onPointerLeave={() => setTurboBoost(false)}
              onPointerCancel={() => setTurboBoost(false)}
              disabled={gamePhase !== 'PLAYING' || boostEnergy <= 4}
              className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-45 whitespace-nowrap ${
                isBoosting
                  ? 'bg-amber-500 text-black shadow-sm'
                  : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)]'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Turbo ({boostEnergy}%)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="px-4 py-3 border-t border-[var(--border)] bg-[var(--card)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 min-w-0">
            {!isPreview && !avatarFailed ? (
              <img
                src={courierPortraitImg}
                alt={courierName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-9 h-9 rounded-full object-cover border border-[var(--border)] shrink-0"
              />
            ) : (
              <span className="w-9 h-9 rounded-full bg-[var(--accent)]/14 text-[var(--accent)] font-bold inline-flex items-center justify-center shrink-0">
                <StoreIcon className="w-4 h-4" />
              </span>
            )}
            <div className="min-w-0">
              <p className="font-semibold text-[var(--text)] truncate">
                {isPreview ? 'Live Courier Route Map' : courierName}
              </p>
              <p className="text-[11px] text-[var(--muted)] truncate">
                {isPreview
                  ? `Sample path to ${neighborhood} · ${activeWeather.label} (${activeWeather.tempC}°C)`
                  : `${storeName} → ${neighborhood} · ${activeWeather.label}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 tabular-nums shrink-0">
            <div className="text-right">
              <p className="text-[11px] text-[var(--muted)]">Route covered</p>
              <p className="font-mono font-bold text-[var(--accent)]">
                {Math.round(smoothProgress)}%
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text)]">
              <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{etaMinutes} min</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
