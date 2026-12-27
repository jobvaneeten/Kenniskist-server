import { Schema, MapSchema, ArraySchema, type } from "@colyseus/schema";

export class BotsenPlayer extends Schema {
  @type("float32") x: number = 0;
  @type("float32") y: number = 0;
  @type("float32") z: number = 0;
  @type("float32") h: number = 0;         // waar de neus heen wijst
  @type("float32") vx: number = 0;
  @type("float32") vz: number = 0;
  @type("number")  drift: number = 0;     // -1, 0 of 1
  @type("number")  laad: number = 0;      // vonken bij het driften: 0, 1 of 2
  @type("boolean") turbo: boolean = false;
  @type("number")  stuur: number = 0;     // stand van de voorwielen
  @type("boolean") isBot: boolean = false;
  @type("string")  shirt: string = "";
  @type("string")  wearing: string = "";
  @type("string")  name: string = "Speler";
  @type("string")  color: string = "";    // kart-kleur (hex)
  @type("number")  balloons: number = 3;
  @type("boolean") alive: boolean = true; // false = ballonnen op, komt zo terug
  @type("number")  score: number = 0;     // geknapte ballonnen van anderen
  @type("number")  hitSeq: number = 0;    // telt elke treffer
  @type("number")  plekSeq: number = 0;   // de server zette je neer: neem die plek over
  @type("boolean") veilig: boolean = false;  // even onkwetsbaar
  @type("boolean") bubbel: boolean = false;  // schild
  @type("string")  item: string = "";     // "" | bal | raket | bom | schild | turbo
  @type("number")  itemCount: number = 0;
  @type("number")  terugIn: number = 0;
}

// Blok met een verrassing (vaste plek; active = false tot hij terugkomt)
export class BotsenBox extends Schema {
  @type("float32") x: number = 0;
  @type("float32") z: number = 0;
  @type("boolean") brug: boolean = false;
  @type("boolean") active: boolean = true;
}

export class BotsenShell extends Schema {
  @type("float32") x: number = 0;
  @type("float32") y: number = 0;
  @type("float32") z: number = 0;
  @type("float32") h: number = 0;
  @type("string")  kind: string = "bal";  // bal | raket
  @type("string")  van: string = "";
}

export class BotsenRoomState extends Schema {
  @type({ map: BotsenPlayer }) players = new MapSchema<BotsenPlayer>();
  @type({ map: BotsenShell })  shells  = new MapSchema<BotsenShell>();
  @type([BotsenBox])           boxes   = new ArraySchema<BotsenBox>();
  @type("string")  phase: string = "lobby";   // lobby | countdown | playing | gameover
  @type("number")  countdown: number = 0;
  @type("number")  timeLeft: number = 150;
  @type("number")  tijd: number = 0;          // klok van de server in ms
}
