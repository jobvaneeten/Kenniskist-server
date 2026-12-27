import { Schema, MapSchema, ArraySchema, type } from "@colyseus/schema";

export class PlayerState extends Schema {
  @type("float32") x: number = 0;
  @type("float32") z: number = 0;
  @type("float32") rotY: number = 0;
  @type("float32") vx: number = 0;
  @type("float32") vz: number = 0;
  @type("number")  team: number = 0;       // 0 = rood (verdedigt +z), 1 = blauw
  @type("string")  shirt: string = "";
  @type("string")  wearing: string = "";   // JSON: { broek, sokken, schoenen, ... }
  @type("string")  name: string = "Speler";
  @type("boolean") isBot: boolean = false;
  @type("boolean") boosting: boolean = false;
  @type("float32") glij: number = 0;       // seconden nog aan het glijden (tackle)
  @type("float32") val: number = 0;        // seconden nog gevallen (getackeld)
  @type("number")  trapSeq: number = 0;    // telt elke trap (animatie)
  @type("number")  plekSeq: number = 0;    // de server zette je neer: neem die plek over
  @type("number")  goals: number = 0;
  @type("string")  emote: string = "";
  @type("number")  emoteSeq: number = 0;
  // alleen op de server
  stamina = 1; op = false;
}

export class BallState extends Schema {
  @type("float32") x: number = 0;
  @type("float32") y: number = 0.3;
  @type("float32") z: number = 0;
  @type("float32") vx: number = 0;
  @type("float32") vy: number = 0;
  @type("float32") vz: number = 0;
  @type("string")  van: string = "";       // wie de bal aan de voet heeft (sessionId, k0/k1 = keeper, leeg = los)
  @type("number")  nr: number = 0;         // telt elke aanraking
}

export class RocketRoomState extends Schema {
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type([PlayerState]) keepers = new ArraySchema<PlayerState>();          // [rood, blauw]
  @type(BallState)  ball    = new BallState();
  @type("number")   scoreA: number = 0;
  @type("number")   scoreB: number = 0;
  @type("string")   phase: string = "lobby";   // lobby | countdown | playing | goal | gameover
  @type("number")   countdown: number = 0;
  @type("number")   timeLeft: number = 150;
  @type("boolean")  verlenging: boolean = false;   // gelijk na de tijd: het volgende doelpunt wint
  @type("string")   maker: string = "";            // wie het laatste doelpunt maakte
  @type("number")   tijd: number = 0;              // klok van de server in ms (voor vloeiend tekenen)
}
