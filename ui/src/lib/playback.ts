export interface PlaybackMode {
  id: string;
  label: string;
}

export interface PlaybackState {
  playing: boolean;
  rate: number;
  currentTime: number;
  duration: number;
  status: string;
  mode?: string;
  scanAxis?: string;
  diffType?: "fraunhofer" | "fresnel";
  diffKind?: "slit" | "circle" | "polygon";
  modes?: PlaybackMode[];
  timeLabel?: string;
  timeText?: string;
}
