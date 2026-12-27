import { Schema, MapSchema, type } from "@colyseus/schema";

export class PBPlayer extends Schema {
  @type("float32") x: number = 0;
  @type("float32") y: number = 0;
  @type("float32") z: number = 0;
  @type("float32") rotY: number = 0;
  @type("float32") pitch: number = 0;
  @type("float32") vx: number = 0;
  @type("float32") vz: number = 0;
  @type("number")  team: number = 0;        // 0 = rood, 1 = blauw
  @type("string")  shirt: string = "";
  @type("string")  wearing: string = "";    // JSON: { broek, sokken, schoenen, ... }
  @type("string")  name: string = "Speler";
  @type("boolean") isBot: boolean = false;
  @type("number")  hp: number = 3;
  @type("number")  score: number = 0;       // hoe vaak je iemand uitschakelde
  @type("number")  uit: number = 0;         // hoe vaak je zelf uit was
  @type("boolean") alive: boolean = true;
  @type("boolean") hurk: boolean = false;
  @type("boolean") laadt: boolean = false;  // aan het herladen
  @type("boolean") schild: boolean = false; // net terug: even onkwetsbaar
  @type("number")  schotSeq: number = 0;
  @type("number")  plekSeq: number = 0;     // de server zette je neer: neem die plek over
  @type("number")  respawnIn: number = 0;
  // alleen op de server
  vy = 0; los = 0; wil = 0;
}

export class PaintballState extends Schema {
  @type({ map: PBPlayer }) players = new MapSchema<PBPlayer>();
  @type("number")  scoreA: number = 0;       // team rood
  @type("number")  scoreB: number = 0;       // team blauw
  @type("string")  phase: string = "lobby";  // lobby | countdown | playing | gameover
  @type("number")  countdown: number = 0;
  @type("number")  timeLeft: number = 150;
  @type("string")  map: string = "dorp";     // dorp | bos | stad (heet in de site Kasteel)
  @type("number")  tijd: number = 0;         // klok van de server in ms
}
