export interface PlayerChip {
  id: string;
  name: string;
  rating: number;
}

export interface MatchView {
  id: string;
  field: number;
  score1: number;
  score2: number;
  finished: boolean;
  team1: PlayerChip[];
  team2: PlayerChip[];
}

export interface RoundViewData {
  id: string;
  number: number;
  status: "proposed" | "playing" | "finished";
  matches: MatchView[];
  resting: PlayerChip[];
}
