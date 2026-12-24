/* Word Forge — offline curated crossword levels.
 * Format: WHEEL|WORD,row,col,dir;WORD,row,col,dir...   (dir h = across, v = down)
 * Every puzzle was generated and verified offline: targets are dictionary words spellable
 * from the wheel (respecting letter multiplicities), grids are connected, crossings agree,
 * and no unintended adjacent runs exist. Bonus words are computed from the dictionary below.
 */
(function () {
  'use strict';
  var CHAPTERS = ['Ember Peaks', 'Coral Cove', 'Sunlit Orchard', 'Velvet Library', 'Aurora Ridge', 'Golden Citadel'];
  var RAW = [
    'SPA|SPA,1,0,h;ASP,0,0,v',
    'TAR|TAR,0,0,h;RAT,0,2,v',
    'ASP|ASP,1,0,h;SAP,0,0,v',
    'ERA|ERA,0,0,h;ARE,0,2,v',
    'RAM|RAM,0,0,h;ARM,0,1,v',
    'LIED|LIED,2,0,h;IDLE,2,1,v;LID,4,1,h;LED,0,3,v',
    'TILE|TILE,2,0,h;LIE,0,3,v;LET,0,0,v;LIT,2,2,v',
    'KIND|KIND,2,0,h;KIN,1,1,v;KID,0,3,v;INK,1,3,h',
    'HERO|HERO,2,0,h;HER,0,2,v;ORE,2,3,v;HOE,2,0,v',
    'LEAF|LEAF,2,0,h;FLEA,1,0,v;LEA,0,2,v;ALE,4,0,h',
    'POUT|POUT,1,2,h;OUT,0,4,v;POT,1,2,v;OPT,3,0,h',
    'OPEN|OPEN,1,2,h;PEN,0,4,v;ONE,1,2,v;EON,2,0,h',
    'INTO|INTO,2,0,h;NIT,0,2,v;TON,0,0,h;NOT,2,1,v;TIN,4,1,h',
    'BLOW|BLOW,1,0,h;BOWL,1,0,v;BOW,0,2,v;LOW,4,0,h;OWL,4,1,v',
    'SNAP|SNAP,2,1,h;SPAN,0,3,v;SPA,2,1,v;PAN,4,0,h;SAP,0,3,h',
    'BRAG|BRAG,2,0,h;BAG,2,0,v;BRA,0,2,v;GRAB,4,0,h;BAR,0,2,h',
    'CRAB|CRAB,2,0,h;BRA,2,3,v;CAB,2,0,v;BAR,4,2,h;CAR,0,1,v',
    'NEAT|NEAT,1,0,h;NET,0,1,v;TAN,1,3,v;ATE,2,3,h;TEN,1,5,v',
    'SNOW|SNOW,1,2,h;NOW,0,4,v;SOWN,1,2,v;WON,4,0,h;OWN,3,0,v',
    'HEAR|HEAR,1,0,h;HARE,0,2,v;ERA,3,2,h;HER,1,0,v;ARE,3,4,v',
    'REAL|REAL,4,2,h;EAR,2,2,v;ERA,2,4,v;ALE,2,0,h;LEA,0,0,v',
    'TEAL|TEAL,2,0,h;LATE,0,0,v;TALE,0,3,v;ATE,0,2,h;EAT,3,3,h',
    'HEAT|HEAT,4,1,h;HATE,1,2,v;TEA,2,0,h;HAT,2,4,v;EAT,0,0,v',
    'RIDE|RIDE,0,0,h;DIRE,0,2,v;IRE,3,0,h;RID,2,2,h;RED,3,1,v',
    'SWAY|SWAY,1,2,h;SAY,1,2,v;SAW,0,4,v;WAY,3,0,h;YAW,1,0,v',
    'BLOWN|BLOWN,4,0,h;BLOW,2,2,v;BOWL,2,2,h;LOW,0,4,v;BOW,4,0,v;NOW,4,4,v',
    'AGILE|AGILE,1,2,h;LIE,0,4,v;AIL,1,2,v;LEG,0,6,v;GALE,3,0,h;GEL,3,0,v',
    'STAIR|STAIR,2,3,h;SAT,0,4,v;ARTS,1,7,v;STAR,2,3,v;SIR,0,4,h;STIR,5,0,h',
    'RAVEN|RAVEN,5,0,h;RAN,4,1,v;VAN,3,4,v;VANE,3,4,h;RAVE,0,7,v;EAR,0,5,h',
    'WOVEN|WOVEN,1,0,h;EON,1,3,v;NOW,0,1,v;NEW,3,3,h;OWE,2,5,v;ONE,2,5,h',
    'DRAWL|DRAWL,0,1,h;WARD,0,4,v;DRAW,0,1,v;RAW,2,4,h;WAR,2,6,v;LAW,2,0,h',
    'BRIEF|BRIEF,2,1,h;FIBRE,1,3,v;FIBER,5,0,h;FIB,2,5,v;RIB,0,1,v;IRE,0,0,h',
    'FERAL|FERAL,5,1,h;FLARE,1,2,v;REAL,2,5,v;LEAF,3,0,h;EARL,0,0,v;EAR,3,5,h',
    'HAREM|HAREM,2,0,h;HARE,0,2,v;MARE,2,4,v;HEAR,2,0,v;HARM,0,2,h;ARM,4,3,h',
    'SCONE|SCONE,3,0,h;CONE,0,4,v;ONCE,1,1,v;SON,1,0,h;NOSE,3,3,v;EON,6,3,h',
    'FIELD|FIELD,3,0,h;FILE,0,2,v;FLED,0,4,v;LIFE,1,0,v;ELF,2,4,h;LIED,3,3,v',
    'STAKE|STAKE,2,2,h;STEAK,0,6,v;SEAT,0,4,v;SKATE,2,2,v;ASK,3,0,h;TAKE,5,2,h',
    'CAMEL|CAMEL,0,2,h;CALM,0,2,v;ELM,0,5,v;CAME,3,0,h;CAM,3,0,v;MALE,5,0,h',
    'BELOW|BELOW,2,1,h;BLEW,0,2,v;BOWEL,0,5,v;BLOW,4,4,h;BOWL,2,7,v;WEB,0,0,h',
    'SWATH|SWATH,3,0,h;HAST,0,3,v;SWAT,1,1,h;WHAT,3,1,v;HAS,5,0,h;HAT,3,4,v',
    'FORGE|FORGE,2,1,h;OGRE,0,3,v;FROG,0,1,h;EGO,2,5,v;FORE,2,1,v;ORE,4,0,h;FOR,4,4,h',
    'STALE|STALE,6,0,h;LATE,3,4,v;LAST,3,1,v;SLATE,3,3,h;TEAL,5,4,h;SALT,0,6,v;SLAT,1,4,h',
    'FARCE|FARCE,3,0,h;RACE,3,2,v;CARE,5,2,h;FACE,3,0,v;FEAR,2,4,v;FAR,2,4,h;ACRE,0,6,v',
    'REMIT|REMIT,4,0,h;MERIT,0,4,v;TIMER,2,0,h;RITE,1,1,v;RIM,0,2,h;EMIT,1,4,h;MITE,0,6,v',
    'GRADE|GRADE,3,0,h;RAGE,3,1,v;GEAR,5,1,h;READ,5,4,v;DARE,7,3,h;ARE,5,6,v;DRAG,0,0,v',
    'CHASE|CHASE,4,2,h;ASH,3,5,v;SAC,2,2,v;CASE,2,0,h;CASH,2,0,v;SEA,0,1,v;HAS,4,3,v',
    'MAKER|MAKER,4,0,h;MAKE,1,3,v;RAKE,2,2,h;ARE,0,5,v;MARK,3,1,v;ARM,0,5,h;MARE,0,7,v',
    'ADOPT|ADOPT,7,2,h;TAP,5,5,v;TOAD,4,3,v;APT,4,1,h;TOP,2,2,v;DOT,2,0,h;PAD,0,0,v',
    'SPORE|SPORE,3,3,h;SORE,3,3,v;PORE,2,5,v;ROPE,0,7,v;POSER,0,3,h;ROSE,6,0,h;PROSE,4,1,v',
    'SMITE|SMITE,2,0,h;STEM,2,0,v;EMIT,4,0,h;ITEM,0,4,v;MITE,0,3,h;MIST,3,4,h;TIME,3,7,v',
    'UPSET|UPSET,4,0,h;SETUP,0,1,v;PET,1,0,h;PEST,1,4,v;SUE,3,4,h;USE,1,6,v;STEP,4,2,v',
    'PLIER|PLIER,4,0,h;RILE,1,3,v;RIPE,2,0,v;PILE,2,2,h;PIER,0,5,v;IRE,4,2,v;PIE,0,5,h',
    'SNIDE|SNIDE,0,1,h;DINE,0,4,v;DEN,2,2,h;END,3,4,h;DIN,2,2,v;SEND,4,0,h;SIDE,1,6,v',
    'ASKEW|ASKEW,3,0,h;WAKE,3,4,v;WEAK,5,1,h;SAKE,0,3,v;SAW,3,1,v;SEW,0,3,h;ASK,4,4,h',
    'RUGBY|RUGBY,2,3,h;BURY,0,3,v;GUY,0,7,v;RUG,0,5,h;GRUB,2,5,v;BUY,5,5,h;RUBY,3,0,h',
    'NATION|NATION,1,0,h;TIN,1,2,v;ANT,3,1,h;NOT,1,5,v;INN,0,0,v;TAN,3,3,v;INTO,5,2,h;ION,5,2,v',
    'REPEAT|REPEAT,6,1,h;TAPER,3,2,v;EATER,4,6,v;TAPE,3,2,h;PEAR,5,4,v;ERA,4,0,h;APE,2,0,v;RATE,0,5,v',
    'SAVING|SAVING,2,1,h;SANG,0,5,v;VAIN,1,2,v;SING,4,0,h;GAIN,4,3,v;SIGN,6,2,h;VISA,0,3,h;SNAG,4,0,v',
    'FOLDER|FOLDER,2,0,h;ROLE,0,2,v;FOR,0,0,h;ELF,2,4,v;FOLD,2,0,v;FLED,4,4,h;LORE,4,5,v;OLDER,2,7,v',
    'UNFAIR|UNFAIR,4,0,h;RAN,4,5,v;RUIN,6,2,h;RAIN,1,1,v;FAIR,2,0,h;AIR,0,3,v;RUN,6,2,v;FAR,0,2,h',
    'MUSCLE|MUSCLE,3,2,h;SLUM,0,2,v;MUSE,0,7,v;MULE,1,0,h;CUE,3,5,v;SUM,0,5,h;USE,3,3,v;ELM,5,5,h',
    'LOUNGE|LOUNGE,4,1,h;LONE,1,6,v;GLUE,2,3,v;LONG,2,0,h;GUN,0,2,v;GLEN,0,2,h;LUNGE,4,1,v;GONE,4,5,v',
    'SACRED|SACRED,3,0,h;SCARE,1,1,v;CEDAR,1,5,v;DEAR,5,0,h;DARE,5,0,v;ACRE,5,2,v;SEAR,0,3,v;READ,7,2,h',
    'FAMINE|FAMINE,4,0,h;FINE,2,4,v;NAME,2,2,v;MAN,2,0,h;FAN,4,0,v;FIN,2,4,h;FEN,0,6,v;AIM,0,0,v',
    'STUPID|STUPID,4,0,h;DUST,4,5,v;SUIT,4,0,v;STUD,2,2,v;TIP,7,0,h;SPIT,2,2,h;DIP,0,3,v;SIP,6,5,h',
    'LOCATE|LOCATE,5,2,h;OCTAL,1,2,v;COLT,2,6,v;LATE,3,0,h;ALTO,2,0,v;COAL,1,1,h;ACT,2,5,h;CAT,0,7,v',
    'GROUND|GROUND,2,2,h;GOURD,2,2,v;ROUND,5,2,h;UNDO,4,5,v;OUR,7,5,h;GUN,0,6,v;RUNG,0,3,h;GOD,6,0,h',
    'DRAGON|DRAGON,3,1,h;ROAD,0,1,v;DARN,0,6,v;GROAN,0,3,v;ORGAN,3,5,v;RANG,7,3,h;DRAG,0,0,h;AGO,5,4,h',
    'ENAMEL|ENAMEL,5,0,h;MALE,2,4,v;LEAN,2,1,v;MANE,3,3,h;LANE,0,6,v;MEAN,5,3,v;ALE,2,0,h;MEAL,0,3,h',
    'FASTEN|FASTEN,1,1,h;SENT,0,5,v;SANE,0,2,v;FEAST,3,1,h;FEAT,3,1,v;FAST,5,0,h;TAN,5,3,v;NEAT,7,3,h',
    'FOURTH|FOURTH,5,1,h;FROTH,2,5,v;FORTH,3,3,h;FORT,4,2,v;TURF,0,3,v;RUT,0,1,h;ROUT,0,1,v;HUT,7,0,h',
    'DURING|DURING,4,1,h;GRID,4,6,v;GNU,2,2,v;RING,4,3,v;GRIND,2,2,h;RUIN,6,0,h;RID,6,0,v;URN,0,5,v',
    'SUPPER|SUPPER,7,0,h;PURSE,4,0,v;UPPER,4,4,v;USE,5,0,h;PURE,4,3,h;RUSE,1,6,v;SUPER,1,2,h;PUP,0,3,v',
    'LIABLE|LIABLE,2,0,h;LABEL,2,0,v;LIBEL,6,0,h;BAIL,1,2,v;BALL,4,0,h;BILE,0,4,v;BALE,0,4,h;ALL,5,4,v',
    'LAWYER|LAWYER,4,1,h;EARLY,0,4,v;LAYER,0,6,v;REAL,0,3,h;RELAY,1,2,v;EARL,4,5,v;ARE,6,4,h;RYE,2,0,h',
    'COMEDY|COMEDY,4,2,h;DECOY,0,7,v;COME,1,4,h;ODE,4,3,v;MODE,6,0,h;DOME,4,6,v;DYE,7,4,h;CODE,5,1,v;MOD,0,5,v',
    'THREAT|THREAT,4,0,h;HATER,4,1,v;THETA,6,1,h;TREAT,8,0,h;HARE,1,3,v;HEART,2,1,h;EAT,0,5,v;TAT,6,4,v;HEAT,0,4,h',
    'WORKER|WORKER,4,1,h;WORE,2,3,v;ROWER,2,1,h;WORK,4,1,v;ROW,4,6,v;ORE,6,0,h;OWE,6,5,h;WOE,0,4,v;WOKE,0,4,h',
    'ESCAPE|ESCAPE,3,0,h;PEACE,0,2,v;SPACE,0,1,h;EASE,0,5,v;SEEP,1,0,v;PACE,3,4,v;CASE,6,1,h;CAP,5,4,h;SAC,2,5,h',
    'TARGET|TARGET,4,0,h;TREAT,0,5,v;TEAR,1,2,v;GRATE,1,0,v;GREAT,4,3,v;RATE,8,1,h;GATE,1,0,h;TAG,0,5,h;ART,3,5,h',
    'GUITAR|GUITAR,4,2,h;GAIT,4,2,v;RAG,4,7,v;ART,2,5,v;RIG,6,5,h;GUT,7,0,h;RUG,5,0,v;AIR,2,5,h;TAR,0,7,v',
    'IMPOSE|IMPOSE,5,0,h;POISE,1,5,v;SIP,3,2,v;PIE,4,0,v;MOPE,1,3,h;IMP,0,3,v;SOME,5,4,v;POSE,8,1,h;SOP,4,5,h',
    'DEBATE|DEBATE,4,0,h;DEBT,4,0,v;BEAT,6,0,h;BEAD,4,2,v;EAT,4,5,v;ATE,2,1,v;BAT,2,0,h;DAB,0,0,v;DATE,0,0,h',
    'LADDER|LADDER,6,0,h;READ,3,2,v;DREAD,3,1,h;DARE,0,3,v;LEAD,0,5,v;DEAD,0,1,v;EAR,1,5,h;LED,5,4,v;DAD,0,1,h',
    'ENTITY|ENTITY,4,0,h;TINY,4,2,v;TENT,4,4,v;YET,7,2,h;TIE,2,0,v;TINT,2,0,h;TEN,6,0,h;NET,6,4,h;YEN,0,2,v',
    'GARLIC|GARLIC,2,1,h;CIGAR,2,6,v;RAIL,2,3,v;GIRL,2,1,v;GRAIL,4,0,h;CAR,6,4,h;AIR,6,5,v;AIL,0,4,v;LAG,0,3,h',
    'WANDER|WANDER,6,0,h;DEW,4,0,v;DEAN,4,0,h;DREW,5,5,v;DRAWN,8,2,h;WEAN,1,3,v;DARE,2,0,h;WADE,1,3,h;REND,0,6,v',
    'INFECT|INFECT,5,0,h;NICE,2,3,v;TIN,2,1,h;FEN,5,2,v;FIN,7,0,h;ICE,3,3,h;FINE,0,5,v;TIE,5,5,v;TEN,7,4,h',
    'COMBAT|COMBAT,3,0,h;COMB,0,3,v;BOAT,0,5,v;MOAT,2,1,v;ATOM,5,0,h;ACT,2,5,h;BOA,0,5,h;MAT,5,3,v;COT,7,1,h',
    'IGNORE|IGNORE,6,1,h;REGION,1,3,v;REIN,1,3,h;GONER,3,3,h;GORE,2,0,h;GONE,2,0,v;EGO,0,1,v;ION,1,5,v;RIG,3,7,v',
    'SADDLE|SADDLE,7,2,h;LEAD,5,3,v;SALE,5,6,v;SEAL,5,0,h;SLED,5,0,v;ALE,3,1,v;LAD,3,0,h;DEAD,0,2,v;LED,0,0,h',
    'REGION|REGION,3,0,h;IGNORE,0,4,v;GONER,0,1,v;REIGN,5,3,h;IRON,2,7,v;GRIN,5,6,v;OGRE,1,3,h;REIN,5,3,v;GORE,6,0,h',
    'EXPAND|EXPAND,2,0,h;NAPE,2,4,v;AXE,5,2,h;PANE,4,2,v;DEAN,7,1,h;PEA,4,4,h;PAN,3,6,v;NAP,4,0,h;AND,0,5,v',
    'COLLAR|COLLAR,6,0,h;LOCAL,3,4,v;CAROL,3,1,v;COAL,3,1,h;ORAL,4,4,h;ROLL,2,7,v;OAR,2,5,h;ORCA,0,3,v;ARC,1,2,h',
    'DESIRE|DESIRE,3,0,h;SIRE,3,2,v;DEER,3,0,v;RIDE,5,2,h;RISE,0,1,v;IRE,0,0,h;DIRE,0,5,v;SIDE,1,4,h;REED,0,7,v',
    'SUNSET|SUNSET,4,0,h;STUN,1,2,v;TEN,2,2,h;SENT,4,3,v;TUNE,4,5,v;NEST,7,0,h;USE,3,0,v;SET,6,1,v;SUN,0,4,v',
    'PORTER|PORTER,4,1,h;REPORT,0,6,v;POET,1,4,v;RETRO,0,2,v;TORE,0,0,h;ROPE,4,3,v;PORT,4,1,v;ROT,2,0,h;POT,6,3,h',
    'DEFINE|DEFINE,3,0,h;NEED,3,4,v;FIEND,6,0,h;FIN,5,1,v;FEED,0,0,v;FIND,0,0,h;FINE,0,5,v;END,5,4,h;DIE,1,4,h',
    'DAGGER|DAGGER,3,2,h;GEAR,3,5,v;DEAR,3,2,v;GRADE,2,7,v;DARE,6,0,h;DRAG,0,4,v;EGG,6,3,v;ERA,1,3,h;AGED,3,0,v',
    'TENNIS|TENNIS,2,1,h;NINE,2,3,v;SIN,4,1,h;SITE,2,6,v;SENT,4,1,v;NET,5,5,h;INN,6,0,h;TEN,5,7,v;SIT,0,1,v',
    'OVERALL|OVERALL,3,1,h;LOVER,3,7,v;LOVE,6,4,h;ROLE,5,5,v;OVAL,3,1,v;EARL,5,0,h;ORAL,0,6,v;VEAL,2,3,v;OVER,8,3,h;LORE,1,4,h',
    'JEALOUS|JEALOUS,5,0,h;SALE,2,1,v;LOUSE,2,6,v;USE,2,0,h;SOUL,4,4,v;ALSO,5,2,v;SOLE,7,2,h;SUE,0,2,v;ALE,2,5,h;LOSE,0,0,h',
    'HOLIDAY|HOLIDAY,1,0,h;LADY,0,5,v;LOAD,0,1,v;DAILY,3,1,h;AID,3,2,v;LAID,3,4,v;OLD,5,0,h;DIAL,6,4,h;IDOL,3,7,v;LID,5,1,v',
    'CONCERT|CONCERT,3,0,h;TENOR,2,4,v;CRONE,5,2,h;RENT,0,6,v;CORE,3,0,v;TORN,0,2,v;CON,1,1,h;TERN,0,4,h;CORN,5,2,v;NOTE,8,2,h',
    'IMAGINE|IMAGINE,2,1,h;ENIGMA,0,5,v;NAME,5,4,h;MANGE,0,1,h;IMAGE,2,1,v;MAIN,4,0,h;AIM,0,2,v;NAG,5,4,v;MAN,5,6,v;AGE,0,7,v',
    'EXPLODE|EXPLODE,5,1,h;ELOPE,1,7,v;PEEL,2,4,h;PLOD,4,4,v;EXPEL,2,1,v;DOE,5,6,v;DEEP,7,4,h;LED,1,5,v;EEL,2,0,h;ODE,0,0,v',
    'LECTURE|LECTURE,8,0,h;ERECT,4,3,v;ULCER,6,0,h;CURL,5,0,v;LUTE,5,6,v;TREE,4,1,h;ELECT,0,1,v;TRUCE,0,4,v;CRUEL,1,3,h;CULT,3,4,h',
    'OUTCOME|OUTCOME,3,1,h;COMET,3,4,v;COME,6,1,h;MET,5,4,h;OUT,6,2,v;TOO,5,6,v;CUTE,8,0,h;COT,2,1,v;CUT,1,3,v;MUTE,0,7,v',
    'LOYALTY|LOYALTY,4,0,h;LOYAL,0,4,v;ALLOY,0,2,v;ALTO,1,1,h;TALL,2,0,v;TOLL,4,5,v;TALLY,7,2,h;OAT,6,3,v;LOT,0,4,h;TOY,2,6,v',
    'QUARREL|QUARREL,2,0,h;RURAL,2,4,v;RULE,6,2,h;REAL,0,2,v;EQUAL,1,0,v;RULER,0,2,h;RARE,4,4,h;LURE,2,6,v;ARE,5,2,v;ERA,6,5,v',
    'THOUGHT|THOUGHT,5,0,h;THOUGH,3,2,v;TOUGH,3,2,h;TOUT,5,6,v;THOU,8,1,h;OUGHT,1,0,v;THUG,0,5,v;HUG,1,5,h;TOT,0,3,h;HUT,7,5,h',
    'INSTANT|INSTANT,1,1,h;TITAN,1,7,v;STAIN,1,3,v;SAINT,4,1,h;TINT,4,5,v;SATIN,7,3,h;STINT,4,1,v;TAN,0,5,v;NIT,0,1,v;SIN,6,0,h',
    'PASSAGE|PASSAGE,3,0,h;GASP,2,1,v;SAGA,2,4,v;SAGE,5,3,h;GAS,5,5,v;SAP,5,3,v;GAPE,0,6,v;PAGE,0,4,h;SPA,7,5,h;SAG,6,7,v',
    'THUNDER|THUNDER,3,0,h;HUNTER,0,0,v;DUNE,0,5,v;THEN,0,3,v;UNDER,3,2,v;TREND,7,1,h;HUNT,0,0,h;RENT,3,6,v;RUNE,5,4,h;DEN,0,5,h',
    'SWALLOW|SWALLOW,4,0,h;ALLOW,3,4,v;ALSO,4,2,v;LAW,2,1,v;WALL,4,6,v;WAS,6,0,h;LOW,2,1,h;SAW,4,0,v;WOW,0,3,v;SOW,0,1,h',
    'FIREFLY|FIREFLY,4,0,h;FIRE,4,0,v;FIERY,4,4,v;FLIER,0,2,v;FLYER,2,6,v;FILE,1,0,h;RELY,8,1,h;RIFLE,6,0,h;LIFE,2,4,h;LIE,0,7,v',
    'DOLPHIN|DOLPHIN,4,1,h;OLD,2,1,v;HIND,2,7,v;HOP,4,5,v;IDOL,1,3,v;POND,2,0,h;HIP,6,3,h;HID,6,3,v;NIP,0,0,v;LID,8,1,h',
    'BLOSSOM|BLOSSOM,5,0,h;LOSS,2,3,v;BLOOM,3,1,h;BOOM,0,5,v;BOSS,1,4,h;SOLO,1,7,v;LOOM,5,1,v;SOB,5,4,v;BOO,7,0,h;MOSS,5,6,v',
    'WELCOME|WELCOME,6,0,h;MOLE,3,6,v;WOE,4,1,v;COW,5,4,v;ELM,3,4,h;COME,0,4,v;MOW,1,3,h;EWE,4,0,h;LOW,6,2,v;OWE,2,0,v',
    'NATURAL|NATURAL,4,0,h;ULTRA,0,5,v;ALTAR,1,1,v;NATAL,2,3,h;AURA,0,4,h;LUNAR,4,6,v;TUNA,6,4,h;TURN,8,4,h;RUT,4,4,v;RAT,1,0,h',
    'LUGGAGE|LUGGAGE,2,1,h;GALE,1,5,v;GAUGE,4,1,h;EGG,2,7,v;AGE,4,2,v;ALE,6,0,h;GLUE,4,4,v;GAL,5,0,v;GEL,7,3,h;GAG,0,3,v',
    'MENTION|MENTION,3,1,h;NINE,0,2,v;NEON,0,7,v;NONE,1,4,h;MINT,0,0,h;MET,0,0,v;ITEM,3,5,v;OMIT,6,4,h;TEN,6,7,v;NET,1,4,v',
    'LIBRARY|LIBRARY,2,1,h;RAIL,2,6,v;BAIL,4,4,h;LIAR,2,1,v;BRIAR,4,4,v;BAR,8,2,h;BRA,5,0,h;LAY,0,7,v;RIB,0,3,v;AIL,7,4,h',
    'UNHAPPY|UNHAPPY,2,0,h;HAPPY,1,3,v;PUPA,1,0,v;NAP,0,5,v;HAY,5,1,h;PAY,4,3,h;YAP,4,5,v;PUP,6,5,h;PAN,6,7,v;PUN,8,5,h',
    'TRAFFIC|TRAFFIC,4,1,h;CRAFT,0,1,v;FACT,2,7,v;FAIR,3,3,v;CART,6,1,h;AIR,6,2,v;ARC,8,1,h;CAR,0,1,h;FAT,2,0,h;RAFT,2,5,v',
    'PREPARE|PREPARE,4,0,h;PAPER,0,5,v;PARER,0,1,v;RARE,1,0,h;PEAR,4,0,v;REAR,7,0,h;RAP,6,2,v;PEP,0,3,v;PEA,0,5,h;EAR,4,6,v;ERA,6,5,h',
    'FORWARD|FORWARD,5,1,h;ARROW,3,3,v;DWARF,3,5,v;WARD,3,2,h;WORD,2,7,v;RAW,7,1,h;FORD,5,1,v;DRAW,0,2,v;ROAR,1,2,h;WAD,0,0,h;FAD,7,5,h',
    'SIMILAR|SIMILAR,6,1,h;SAIL,4,4,v;SLIM,4,4,h;RAIL,4,2,v;RAM,6,7,v;MAIL,1,5,v;LIAR,2,3,h;AIL,0,3,v;AIR,4,0,h;MAR,0,2,h;ARM,8,5,h',
    'PRIMARY|PRIMARY,4,1,h;PARRY,2,6,v;RAMP,2,3,h;ARM,2,4,v;MAY,6,4,h;RIM,4,2,v;YAM,0,5,v;ARMY,0,2,h;AIM,6,0,h;IMP,2,1,v;PAIR,5,0,v',
    'KINGDOM|KINGDOM,6,0,h;DOING,2,3,v;KIND,2,0,h;MIND,4,2,h;GOD,2,5,v;ION,0,2,v;KID,2,0,v;MID,0,1,h;KING,5,1,v;DIM,6,4,v;MONK,8,4,h',
    'SERVICE|SERVICE,1,1,h;SIEVE,0,5,v;RISE,4,2,h;SEVER,0,2,v;EVER,1,7,v;SERVE,4,4,v;VERSE,6,2,h;VICE,8,1,h;VIE,3,5,h;ICE,3,0,h;RICE,2,0,v',
    'PUDDING|PUDDING,6,0,h;UNDID,2,3,v;DID,4,1,h;GIN,4,5,v;DUG,2,2,h;PIN,6,0,v;DIN,6,2,v;GUN,6,6,v;PUN,8,4,h;GNU,4,5,h;DIG,0,4,v',
    'HARMONY|HARMONY,8,1,h;MAYOR,4,3,v;MANOR,4,3,h;YARN,6,3,h;RAYON,0,5,v;ARMY,0,4,h;MANY,2,2,h;OAR,2,7,v;HYMN,0,2,v;MAN,3,0,h;MAR,3,0,v',
    'SOCIETY|SOCIETY,7,0,h;STOIC,4,3,v;SOY,6,1,v;COST,4,1,h;SITE,5,5,v;COT,2,4,v;SIT,5,5,h;TIC,2,1,v;ICE,2,3,h;TOE,0,5,v;YET,3,7,v',
    'POULTRY|POULTRY,3,0,h;POUTY,0,4,v;POUT,1,2,v;PLOT,1,2,h;POUR,3,0,v;ROUT,6,0,h;TOY,6,3,v;OPT,7,3,h;YOUR,3,6,v;PUT,5,5,h;TRY,8,1,h',
    'SURVIVE|SURVIVE,6,0,h;VIRUS,2,0,v;RISE,3,6,v;SURE,4,2,v;VIE,2,0,h;USE,0,2,v;USER,0,2,h;RUSE,4,0,h;SIR,3,4,h;SIRE,5,4,v',
    'RAINBOW|RAINBOW,4,0,h;ROBIN,4,0,v;BRAIN,4,4,v;WORN,4,6,v;BROWN,0,3,v;BROW,0,3,h;BARON,2,0,h;AIR,6,4,h;NOR,8,0,h;BAR,6,2,v;BRA,0,1,v',
    'ILLEGAL|ILLEGAL,2,0,h;LEGAL,2,6,v;GALE,2,4,v;AGILE,5,0,h;GAL,4,0,v;GILL,4,2,v;ILL,7,1,h;ALE,1,1,v;ALL,6,5,h;AGE,0,3,v;LEG,4,4,h',
    'SYMPTOM|SYMPTOM,5,1,h;STOMP,4,5,v;SPOT,5,1,v;STY,3,2,v;MOP,5,7,v;TOPS,8,3,h;TOP,7,0,h;POST,3,0,h;SPY,2,0,v;MOST,0,3,v;SOY,2,3,h',
    'PEACOCK|PEACOCK,5,0,h;PEAK,5,0,v;CAPE,5,3,v;COPE,5,5,v;POKE,2,1,v;PACE,2,1,h;APE,0,4,v;CAKE,0,3,h;PACK,2,6,v;PEA,7,5,h;OAK,6,7,v',
    'PASSION|PASSION,6,1,h;SPIN,5,1,v;SIP,6,3,v;PAN,8,3,h;ION,6,5,v;SPAN,3,7,v;SNIP,4,4,h;OASIS,2,4,v;PIANO,2,0,h;SNAP,0,2,v;SIN,0,2,h',
    'UPRIGHT|UPRIGHT,3,1,h;RIGHT,2,4,v;TRIP,6,4,h;GRIP,0,2,v;HIP,5,6,v;GRIT,0,7,v;GIRTH,5,0,h;RIG,0,5,h;RIP,5,2,v;TIP,7,0,h;GUT,5,0,v',
    'WITNESS|WITNESS,2,1,h;SWINE,2,6,v;SINEW,6,3,h;TWINE,1,1,v;WISE,4,3,v;NEWS,4,1,h;WINE,7,0,h;TEN,0,4,v;NEW,6,5,v;SITE,0,2,h;TWIN,8,4,h',
    'FITNESS|FITNESS,5,0,h;FIST,3,5,v;TEN,3,3,v;SENT,3,0,h;SITE,0,1,v;TIN,1,0,h;TIE,5,2,v;SIFT,3,0,v;NEST,7,1,h;FEN,3,5,h;FIN,1,7,v',
    'MESSAGE|MESSAGE,5,1,h;EASE,3,4,v;SAME,3,1,h;MESS,5,1,v;SAGE,8,1,h;SEE,3,7,v;SEEM,0,3,v;GEM,5,6,v;SEAM,0,3,h;AGE,0,5,v;GAME,1,0,h',
    'FLANNEL|FLANNEL,4,1,h;FALLEN,2,7,v;LEAN,4,2,v;FELLA,0,3,v;FALL,0,3,h;LEA,2,3,h;ALL,6,2,h;FEN,7,5,h;FAN,7,0,h;ALE,1,1,h;ELF,5,0,v',
    'PIONEER|PIONEER,2,1,h;PRONE,1,7,v;OPINE,0,2,v;PIER,0,5,v;RIPE,5,4,h;EON,0,1,h;OPEN,4,0,h;REIN,5,4,v;IRE,6,2,h;NOR,3,0,v;NIP,8,4,h',
    'RETREAT|RETREAT,4,0,h;TREAT,0,2,v;ERA,2,5,v;TART,1,0,h;RARE,4,3,v;EATER,7,0,h;REAR,2,4,h;RATE,4,0,v;TERRA,4,6,v;ATE,0,0,v;EAT,8,5,h',
    'WITHOUT|WITHOUT,2,0,h;TOUT,1,4,v;OUT,0,6,v;HIT,0,2,v;WITH,4,2,h;TOW,0,0,v;HUT,4,5,v;WIT,4,2,v;HOT,6,0,h;TOT,6,5,h;TWO,6,7,v',
    'VARIOUS|VARIOUS,3,0,h;SOUR,0,2,v;VISOR,0,0,h;SOAR,2,4,v;VIRUS,5,2,h;VIA,3,0,v;VISA,5,2,v;OAR,8,1,h;SIR,5,6,v'
  ];
  var RAW_DAILY = [
    'SCARE|SCARE,2,2,h;RACE,1,4,v;ACRE,4,1,h;ARE,0,6,v;CARE,3,1,v;CAR,0,5,h;SEAR,6,0,h',
    'LABOR|LABOR,3,1,h;BOAR,1,2,v;ORAL,2,5,v;LOB,1,0,h;OAR,2,5,h;BOA,0,6,v;ROB,0,4,h',
    'BATHE|BATHE,2,0,h;HATE,2,3,v;BATH,2,0,v;HEAT,5,2,h;BET,3,5,v;BAT,0,2,v;BEAT,0,2,h',
    'THROW|THROW,2,1,h;WORTH,1,4,v;WHO,5,3,h;HOW,2,2,v;ROW,4,0,h;HOT,0,1,v;ROT,4,0,v',
    'LAPEL|LAPEL,3,2,h;ALL,1,2,v;PALE,0,5,v;LEAP,1,0,h;ALE,0,0,v;PLEA,3,4,v;LAP,6,3,h',
    'BRAKE|BRAKE,7,0,h;BARK,5,1,v;BARE,5,1,h;BAKER,1,3,v;RAKE,3,1,h;BREAK,1,3,h;BAKE,0,6,v',
    'EATEN|EATEN,1,0,h;NET,0,0,v;NEAT,0,3,v;TAN,3,3,h;ANT,2,5,v;ATE,2,5,h;TEN,1,7,v',
    'DOING|DOING,2,0,h;DOG,0,4,v;NOD,0,0,v;ION,2,2,v;DIN,4,0,h;DIG,4,0,v;GOD,0,2,h',
    'CAROL|CAROL,2,1,h;COAL,0,2,v;CORAL,1,4,v;ORAL,5,1,h;ORCA,0,0,h;ARC,4,4,h;OAR,5,1,v',
    'CREDO|CREDO,5,2,h;DECOR,1,3,v;CORE,3,3,h;RODE,0,6,v;CORD,0,4,h;CODE,2,0,h;ROE,1,1,v',
    'INSULT|INSULT,4,0,h;SUIT,2,0,v;UNTIL,2,5,v;UNIT,4,3,v;NIT,7,1,h;STUN,2,0,h;NUT,3,5,h;SLIT,0,7,v',
    'HURDLE|HURDLE,3,0,h;HERD,0,3,v;HER,1,2,h;HURL,2,1,v;LURE,5,1,h;RULE,5,3,v;DUEL,7,0,h;RED,2,5,v',
    'GROOVE|GROOVE,3,0,h;GORE,0,5,v;GROVE,1,3,v;ROVE,5,0,h;OVER,0,1,v;OGRE,0,4,h;ROE,0,0,h;EGO,0,7,v',
    'INDOOR|INDOOR,1,2,h;ODOR,1,6,v;DONOR,4,2,h;DOOR,3,3,v;NOR,6,1,h;NOD,6,1,v;RID,0,2,v;ROD,2,0,h',
    'SPIRIT|SPIRIT,2,2,h;TRIP,1,5,v;SPIT,4,4,h;STRIP,2,2,v;SIP,4,4,v;RIP,0,3,v;IRIS,4,6,v;STIR,0,0,h',
    'SUBTLE|SUBTLE,4,0,h;BUST,2,0,v;BEST,2,0,h;LUTE,1,5,v;BET,4,2,v;BUS,0,2,v;USE,2,5,h;LET,1,7,v',
    'STREAM|STREAM,7,0,h;MASTER,3,3,v;TAMER,3,1,h;STEAM,5,3,h;TRAM,2,7,v;REST,5,0,v;SAME,0,4,v;SMART,1,2,h',
    'FINGER|FINGER,8,0,h;FRINGE,3,4,v;FEIGN,6,0,h;GRIEF,3,0,h;FINE,0,3,v;RING,1,2,h;REIN,4,4,h;FINER,2,7,v',
    'DONKEY|DONKEY,5,1,h;EON,3,3,v;DONE,2,5,v;ODE,2,4,h;DOE,3,1,h;DENY,5,1,v;END,7,0,h;ONE,0,6,v',
    'PROMPT|PROMPT,1,0,h;PORT,1,4,v;POP,1,0,v;POT,4,2,h;ROT,0,2,v;PROP,4,2,v;MOP,7,0,h;OPT,6,2,h',
    'HUMBLE|HUMBLE,4,1,h;HELM,2,5,v;MULE,3,2,v;HUE,6,0,h;HEM,2,5,h;ELM,0,7,v;BLUE,0,4,h;HUM,6,0,v',
    'UNABLE|UNABLE,5,0,h;BALE,4,2,v;ABLE,3,4,v;LANE,3,3,h;NUB,4,0,v;LEAN,0,5,v;BANE,1,2,h;LAB,0,5,h',
    'BUTLER|BUTLER,3,2,h;RULE,0,6,v;BLURT,0,3,h;BLUE,3,2,v;BRUTE,5,0,h;TUBE,3,0,v;REBUT,3,7,v;BELT,7,4,h',
    'FRIGHT|FRIGHT,2,0,h;GIRTH,2,3,v;FIGHT,2,0,v;RIGHT,4,3,h;RIFT,1,7,v;GIFT,4,5,v;HIT,0,5,v;FIG,6,5,h',
    'SWITCH|SWITCH,2,2,h;WITCH,2,3,v;WISH,6,0,h;ITCH,4,2,h;WITH,5,1,v;THIS,8,0,h;WIT,0,5,v;HIT,2,7,v',
    'SUSPECT|SUSPECT,0,1,h;UPSET,0,2,v;SETUP,2,2,h;PEST,2,6,v;SET,5,4,h;CUTE,4,0,h;STEP,5,4,v;USE,7,2,h;CUP,6,2,v;CUT,4,0,v',
    'COMPASS|COMPASS,0,0,h;SCAMP,0,6,v;PASS,0,3,v;MOSS,3,0,h;SPASM,3,2,v;SAP,4,4,h;MAP,3,0,v;SOAP,6,2,h;SAC,2,5,h;CAM,7,0,h',
    'TYPICAL|TYPICAL,3,0,h;CLAP,3,4,v;PLAIT,5,2,h;CLIP,0,2,v;PITY,1,0,v;TAIL,0,6,v;PAIL,5,2,v;ICY,0,1,h;CAP,1,5,h;PLAY,8,1,h',
    'MASSIVE|MASSIVE,2,0,h;AMISS,1,0,v;MESS,1,6,v;MASS,4,3,h;SAVE,4,5,v;VISA,1,4,v;MISS,4,3,v;VASE,0,2,v;VIA,6,5,h;AIM,6,7,v',
    'SLIPPER|SLIPPER,4,0,h;PIPER,0,6,v;PIER,3,2,v;LISP,2,3,h;PLIER,4,4,v;RIPE,8,4,h;SPIEL,4,0,v;SLIP,0,3,h;SIRE,5,7,v;LIE,8,0,h',
    'NEGLECT|NEGLECT,3,1,h;GENTLE,2,5,v;ELECT,5,1,h;LET,6,5,h;LENT,5,2,v;GLEE,0,2,v;GLEN,0,2,h;EEL,1,0,h;NET,1,7,v;GEL,0,0,v',
    'PAYMENT|PAYMENT,2,0,h;MEAT,0,1,v;MEANT,0,1,h;MATEY,2,3,v;EMPTY,5,3,h;PANE,5,5,v;PEAT,8,4,h;TEN,0,5,v;MANY,6,0,h;MAY,5,1,v',
    'PROJECT|PROJECT,3,0,h;CREPT,2,1,v;TORE,3,6,v;PORE,5,1,h;JET,6,5,h;COPE,0,4,v;PORT,1,3,h;TOP,6,7,v;JOT,6,5,v;PET,8,3,h',
    'VOLCANO|VOLCANO,4,0,h;COLON,0,5,v;VOCAL,2,1,h;COOL,1,2,v;COAL,4,3,v;NOVA,6,0,h;COO,0,5,h;VAN,4,0,v;OVAL,0,7,v;LOAN,7,3,h',
    'LEISURE|LEISURE,5,0,h;ISLE,5,2,v;RUSE,5,5,v;REEL,8,0,h;RILE,3,0,v;REUSE,3,0,h;SURE,2,6,v;LURE,0,1,v;SEE,1,4,v;USE,1,3,h',
    'WRINKLE|WRINKLE,4,1,h;WREN,1,4,v;LIKE,1,7,v;LINER,0,2,v;RILE,0,0,h;LINE,4,6,v;LIEN,6,3,h;REIN,0,0,v;IRK,6,4,v;WINE,4,1,v',
    'VICTORY|VICTORY,7,0,h;RIOT,4,3,v;IVORY,4,0,h;TRIO,2,0,v;COY,2,4,v;CRY,5,6,v;COT,2,4,h;ROT,0,6,v;TRY,2,0,h;IVY,0,2,v',
    'SUPPOSE|SUPPOSE,4,1,h;SPOUSE,2,5,v;POSSE,2,2,h;SOUP,4,1,v;POPE,4,3,v;SUE,6,5,h;USE,0,6,v;PEP,0,2,v;SOP,0,0,h;OPUS,0,4,h',
    'HUNDRED|HUNDRED,2,1,h;UNDER,0,4,v;HERD,1,6,v;UDDER,2,2,v;RED,4,4,h;RUDE,6,2,h;DUE,0,3,h;DEN,6,4,v;HUE,5,0,h;HEN,8,2,h',
    'PATIENT|PATIENT,6,1,h;PAINT,3,6,v;INEPT,3,3,h;PINE,5,4,v;PIT,6,1,v;TINT,0,7,v;TEN,1,4,v;PANT,1,1,h;ATE,8,0,h;PAIN,1,1,v',
    'INCLUDE|INCLUDE,6,1,h;INDUCE,3,5,v;NUDE,8,2,h;LUCID,3,1,v;DINE,3,4,h;DUEL,4,0,h;LIEN,1,7,v;END,6,7,v;LEND,0,4,v;DUNE,1,1,h',
    'THROUGH|THROUGH,4,0,h;OUGHT,2,5,v;THOUGH,2,3,v;TOUGH,4,0,v;ROUGH,0,1,v;HURT,2,0,h;ROUT,0,1,h;OUT,2,5,h;GUT,0,7,v;HUG,8,0,h'
  ];
  var DICT_RAW = 'able about above abuse ace acid acre act actor acute adapt add adept admit ado adobe adopt adore adult aft after again age aged agent agile aging ago agony agree ahead aid aide ail aim air alarm album ale alert algae alias alibi alien align alike alive all alley allow alloy aloha alone along aloof aloud alpha also altar alter alto amber amble amend amid amiss amok among amp ample amuse and angel anger angle angry ankle annex annoy ant any apart ape apple apply apron apt arc arch are area arena argue aria arise ark arm armor army aroma arose array arrow arson art arts ash aside ask askew asp asset ate atlas atom attic audio audit augur aunt aura auto avail avert avid avoid await awake award aware away awe awful axe axes axis aye baby back bacon bad badge badly bag bagel baggy bail bait bake baker bald bale ball balm balmy bamboo ban band bane bang banjo bank bar bare barge bark barn baron barrow base bash basic basil basin basis bask basket bass bat batch bath bathe baton battle batty bay beach beacon bead beak beam bean bear beard beast beat beauty become bed bee been beer before beg began begin begun behind being belief bell belly belong below belt bench bend berry berth beside best bet better beyond bib bid big bike bile bill bin bind bird birth bison bit bite bitter black blade blame bland blank blast blaze blazer bleach bleak bleat bleed blend bless blew blind blink bliss blitz bloat blob block blond blood bloody bloom blossom blot blouse blow blown blue blues bluff blunt blur blurb blurt blush boa boar board boast boat bob bobby body bog boil boiler bold bolt bomb bond bone bonnet bonus boo book boom boost boot booth booty booze borax border bore bored born borrow boss bossy botch both bottle bottom bough bounce bound bounty bout bow bowel bowl box boxer boy bra brace brag braid brain brake bran branch brand brash brass brat brave bravo brawl bread break breath breed breeze brew briar bribe brick bride bridge brief bright brim brine bring brink brisk broad broke broken bronze brooch brood brook broom broth brow brown brush brute bubble buck bucket buckle bud buddy budge budget buffet bug buggy bugle build built bulb bulge bulk bulky bull bullet bully bump bun bunch bundle bunk bunny burden burger burly burn burnt burrow burst bury bus bush bust busy but butler butter button buy cab cabin cable cache cactus cad cadet cafe cage cagey cairn cake calf call calm cam came camel cameo camera camp can canal candle candy cane cannon canoe canon canvas canyon cap cape caper car carat carbon card care cargo carol carpet carrot carry cart carve case cash cask cast caste castle cat catch cater cattle cause cave cavern cedar cell cellar cello center chafe chain chair chalk champ chance change chant chaos chap chapel char charge charm chart chase chat cheap cheat check cheek cheer cheese chef cherry chess chest chew chick chief child chili chill chime chin china chip chirp chisel choice choir choke choose chop chord chore chose chosen chow chuck chump chunk church churn cider cigar cinch circa circle circus citrus civic civil claim clam clamp clang clap clash clasp class claw clay clean clear clerk clever click client cliff climb cling clip cloak clock clone close cloth cloud cloudy clover clown club cluck clue clump clung clutch coach coal coarse coast coat cob cobra cocoa cod code coffee cog coil coin cold collar colon colony color colt column comb combat come comedy comet comic comma common compass con concert conch condo cone coo cook cookie cool cop cope copper copy coral cord core cork corn corner corny cost cot cotton couch cough could count county couple courage course court cousin coven cover covet covey cow coy coyote cozy crab crack cradle craft cramp crane crank crash crate crave crawl crayon craze crazy creak cream create credit credo creed creek creep crepe crept crest crew cricket cried crime crisp crock crone crony crook crop cross crow crowd crown crude cruel cruise crumb crush crust cry crystal cub cube cubic cuckoo cud cue cult cumin cup cur curb cure curio curious curl curly curry curse curtain curve curvy cushion custom cut cute cycle cypress dab dad daddy dagger daily dairy daisy dam damage damp dance dancer dandy danger dare daring dark darn dart dash data date dated datum daunt dawn day daze dazzle dead deal dealt dean dear death debate debit debt debug debut decade decal decay decent decide deck decode decor decoy decree decry deed deem deep deeply deer defeat defend define degree deity delay delete delta delve demand demon den denial denim dense deny depart depend deploy depot depth derby desert design desire desk detail detect deter device devil devote dew dial diaper diary dice dicey did die diet differ dig digest digit dim dime din dine diner dingy dinner diode dip dire direct dirt dirty disc disco dish disk ditch ditto ditty dive diver divide divine dizzy dock doctor dodge doe dog dogma doing doll dollar dolly dolphin domain dome don done donkey donor donut doom door dose dot dote double doubt dough dove dowdy dowel down doze dozen drab draft drag dragon drain drake drama drank drape draw drawer drawl drawn dread dream dress drew dried drier drift drill drink drip drive driven driver droll drone drool droop drop drove drown drum dry dryer dual dub duchy duck due duel dues duet dug duke dull dumb dummy dumpy dunce dune dunk duo during dusk dusky dust dusty dutch duty dwarf dwell dwelt dye dying dynamo each eager eagle ear earl early earn earnest earth ease easel easily east easter easy eat eaten eater eaves ebb ebony echo echoes eclipse edge edict edify edit eel eerie effort egg ego egret eight eighth either eject elbow elder elect elegant elegy elf elite elk elm elope else elude elven elves email embark embed ember emblem emcee emerald emit empire employ empty enable enact enamel encore end endow endure enemy energy engage engine enigma enjoy enrich enroll ensue ensure enter entire entity entry envoy envy enzyme eon epic epoch equal equate equip era erase erect erode errand erupt escape escort essay esteem ether ethic ethics ethnic evade eve even evenly event ever every evict evil evoke ewe exact exalt exam exceed excel except excite excuse exempt exert exile exist exit expand expect expel expert expire explain explode explore export expose extend extent extra eye fable fabric facade face facet fact factor fad fade fail faint fair fairy faith fake falcon fall fallen false fame family famine famous fan fancy fang far farce fare farm farmer farther fashion fast fasten fat fatal fate father fathom fatty faucet fault fauna favor fawn fax fear feast feat fed fee feeble feed feel feet feign fell fella felon felt female femur fen fence feral fern ferry fertile fest fetal fetch feud fever few fewer fib fiber fibre ficus fiddle field fiend fiery fifth fifty fig fight file fill filly film filmy filter filth fin final finch find fine finer finger finish fir fire firefly firm firmly first fiscal fish fisher fishy fist fit fitness five fix fixed fizzy fjord flack flag flail flair flak flake flaky flame flank flannel flap flare flash flask flat flavor flaw flea fled fleece fleet flesh flew flick flier flight fling flint flip flirt flit float flock flog flood floor flora floss flour flout flow flower flown flu flue fluent fluff fluid fluke flume flung flush flute flux fly flyer flying foam foamy fob focal focus foe fog foggy foil foist fold folder folio folk follow folly fond font food fool foolish foot for forage forbid force ford fore foreign forest forever forge forget forgive forgo fork form formal format former formula fort forte forth fortune forty forum forward fossil foster foul found four fourth fowl fox foyer fragile frail frame frank fraud freak freckle free freed freedom freer freeze freight frenzy fresh friar fried friend fright frill fringe frisk frock frog from front frost froth frown froze frozen fruit fry fudge fuel fulfill full fully fumble fume fun fund funeral fungi funky funnel funny fur furnish furor furry further fury fuse fused fusion fuss fussy future fuzzy gab gadget gag gain gait gal gala galaxy gale gallery gallon gallop gamble game gang gap gape garage garden garlic garment garnet gas gasp gate gather gauge gave gavel gawky gaze gazer gear gecko geeky geese gel gem gender gene general genie genius genre gentle genuine germ gesture get ghost ghoul giant giddy gift gig giggle gild gill gilt gimpy gin ginger giraffe girl girly girth gist give given giver glacier glad glade glance gland glare glass glaze gleam glean glee glen glide glimpse glint glitter gloat global globe gloom glory gloss glove glow glue glut glyph gnash gnat gnaw gnome gnu goal goat gob goblet goblin god godly goes going gold golden golem golf golly gone goner good goose gore gorge gospel gossip got gouge gourd govern gown grab grace grade gradual graft grail grain gram grammar grand granite grant grape graph grasp grass grate grave gravity gravy gray graze grease great greed green greet grew grid grief grill grim grime grimy grin grind grip gripe grit groan grocery groove grope gross ground group grove grow growl grown growth grub gruel gruff grump grunt guard guava guess guest guide guild guile guilt guise guitar gulch gulf gull gully gulp gum gumbo gun guppy gust gusto gusty gut gutter guy gym gypsy habit habitat hack had hag haiku hail hair hairy hale half hall halt halve ham hammer hamper hand handle handy hang happen happy harbor hard harden hardly hardy hare harem hark harm harmony harness harp harpy harsh harvest has hash hast haste hasty hat hatch hate hater haul haunt have haven havoc hawk hay hazard haze hazel hazy head heady heal health healthy heap hear heard heart hearth heat heath heave heaven heavy hedge heed heel hefty height heir heist held helix hello helm helmet help helpful hem hemp hen hence her herb herd here hero heron hew hex hid hidden hide high highway hike hill hilly hilt him hind hinder hinge hint hip hippo hire his history hit hitch hive hoax hob hobby hockey hoe hog hoist hold hole holiday hollow holly holy home homer hone honest honey honor hood hoof hook hoop hoot hop hope horde horizon horn horror horse hose host hot hotel hotly hound hour house hovel hover how howdy however howl hub hue hug huge hulk hull hum human humble humid humor hump humus hunch hundred hung hunger hungry hunky hunt hunter hurdle hurl hurry hurt husband hush husk husky hut hutch hybrid hydra hymen hymn hyper ice icily icing icon icy idea ideal idiom idiot idle idler idol idyll ignore ilk ill illegal illness image imagine imbue imitate immense imp impact impel imply import impose impress improve impulse inane inbox inch include income incur indeed index indoor induce inept inert infant infect infer infix inform ingot inherit initial injure injury ink inlet inn inner input insect insert inside insight insist inspect inspire install instant instead insult intact intake intend intense intent inter into intro invade invent invest invite involve ion ionic irate ire iris irk iron irony island isle isolate issue itch itchy item ivory ivy jab jack jacket jade jail jam jamb jar jaw jay jazz jazzy jealous jean jeans jeep jelly jerk jerky jest jet jewel jewelry jiffy jig jilt jive job jog join joint joist joke joker jolly jolt jot journal journey joust jowl joy judge judo jug juice juicy jumbo jump jumpy june jungle junior junk junta jury just justice justify karma kayak kebab keen keep keg kelp ken kennel kept kettle key khaki kick kid kidney kill kiln kilo kilt kin kind king kingdom kinky kiosk kiss kit kitchen kite kitten kitty kiwi knack knave knead knee kneel knelt knew knife knight knit knob knock knoll knot know known koala lab label labor lace lack lad ladder laden ladle lady lag lager lagoon laid lake lamb lame lamp lance land landing lane lanky lantern lap lapel lapse large lark larva laser lash lass lasso last latch late lately later lathe latte laugh launch laundry lava law lawn lawyer lax lay layer lazy lea leach lead leader leaf leafy league leak leaky lean leap learn lease leash least leather leave lecture led ledge leech leery left lefty leg legacy legal legend leggy legion leisure lemon lemur lend length lens lent lentil leper less lesson let letter lettuce level lever levy liable liar libel liberal liberty library lice license lick lid lie lied liege lien life lift light like likely lilac lily limb limbo lime limit limp line linear linen liner lingo link links lion lip lipid liquid liquor lisp list listen lit liter lithe little live lively liver livid lizard llama load loaf loamy loan loath lob lobby lobe lobster local locate lock locus lodge loft lofty log logic login logo loin lone lonely long look loom loop loopy loose loot lord lore lorry lose loser loss lost lot loud lounge louse lousy love lovely lover low lower lowly loyal loyalty lucid luck lucky luggage lull lumber lumen lump lumpy lunar lunch lung lunge lupus lurch lure lurid lurk lush lusty lute luxury lying lymph lynx lyre lyric macaw machine macho macro mad madam made madly magic magma magnet maid mail main maize major make maker male mall malt mambo mamma mammal mammy man manage manager mane manga mange mango mangy mania manic manner manor mansion mantle manual many map maple mar marble march mare margin marine mark market marry mars marsh marvel mash mask mason mass massive mast master mat match mate matey math matter mature mauve maw maxim maximum may maybe mayor maze meadow meal mealy mean meaning meant measure meat medal media medic medical medium meek meet meeting meld melee melody melon melt member memo memory men mend mental mention menu mercy mere merge merit merry mesh mess message messy met metal meter method metro mezzo mice mid middle midge midst might mighty mild mile milk milky mill million mime mimic mince mind mine miner mineral minim minimum minor mint minty minus minute miracle mire mirror mirth miser misery miss missile mission missy mist mistake mite mitt mix mixture moan moat mob mobile mock mod mode model modern modest modify moist molar mold moldy mole moment monarch money monk monkey month mood moon moor moose mop mope moral morale more morning morph mortal mortar mosaic mosque moss mossy most mostly motel moth mother motif motion motive motor motto moult mound mount mourn mouse mouth move mover movie mow mower much muck mucky mucus mud muddy mug mulch mule mummy munch mural murder murky murmur muscle muse museum mush mushy music musical musk musky must musty mute mutual myrrh myself mystery myth nab nadir nag nail naive naked name namely nanny nap nape napkin narrow nasal nasty natal nation native natural nature naval navel navy nay near nearby nearly neat neck need needle needy neglect neigh neither neon nephew nerve nervous nest net network neutral never new newer newly news next nib nice nicer niche niece night nine ninety ninja ninth nip nit noble nobly nobody nod node noise noisy nomad none noodle noon noose nope nor norm normal north nose nosey not notch note nothing notice notion noun nova novel now nowhere nub nuclear nude nudge numb number nun nurse nursery nut nutty nylon nymph oak oaken oar oasis oat oath obese obey object oblige observe obtain obvious ocean octal octet october odd odder oddly odds ode odor off offal offer office officer often ogre oil okay old olden older olive ombre omega omen omit once one onion only onset onto onyx ooze opal open opera opine opinion opium oppose opt optic option opus oral orange orb orbit orca orchard order ore organ orient origin other otter ought ounce our out outcome outdo outdoor outer outfit outline output outside oval ovary ovate oven over overall overt ovine owe owing owl own owner oxide oxygen oyster ozone pace pack package packet pact pad paddle paddy pagan page paid pail pain paint pair pal palace pale paler palm palsy pan pane panel panic pansy pant panther papal paper parade parcel pardon parent parer park parka parrot parry parse part partner party pass passage passion past pasta paste pasture pasty pat patch path patient patio patsy pattern patty pause pave paw pawn pay payment pea peace peach peacock peak peanut pear pearl peasant peat pebble pecan peck pedal peek peel peer peg pelt pen penalty pencil penny people pep pepper percent perch perfect perform perfume perhaps peril period perk perky permit person pesky pest pesto pet petal petty pew phase phone phony photo phrase piano pick picky picnic picture pie piece pier piety pig pigeon piggy pike pile pill pillar pillow pilot pin pinch pine piney pink pinky pint pinto pioneer pipe piper pique pirate pistol pit pitch pith pithy pity pivot pixel pixie pizza place plaid plain plait plan plane planet plank plant plaster plastic plate play player plaza plea plead please pleat plenty plied plier plod plot plow ploy pluck plug plum plumb plumber plume plump plunge plunk plural plus plush ply poach pocket pod poem poet poetry point poise poison poke poker polar pole police policy polish polite polka poll polo polyp pond pony pooch pool poor pop pope poppy popular porch pore pork port porter portion pose poser posit posse possess post pot potato pottery pouch poultry pound pour pout pouty poverty powder power praise prank prawn pray prayer preach prefer prepare present press pretend pretty prevent prey price prick pride pried priest primary prime primo prince print prior prism prison private privy prize probe problem process prod produce product profit program project promise promote prompt prone prong proof prop proper propose prose protect proud prove provide prow prowl proxy prude prune pry psalm pub pubic public pudding pudgy puff puffy pug pull pulp pulpy pulse puma pump pumpkin pun punch punish punk pup pupa pupil puppy pure puree purer purge purple purpose purse pursue push pushy put putty puzzle pyramid quack quad quail quake quality qualm quark quarrel quarry quart quarter quash quasi quay queen queer quell query quest queue quick quid quiet quill quilt quirk quit quite quiz quota quote rabbi rabbit rabid race racer rack radar radio raft rag rage raid rail rain rainbow rainy raise rake rally ram ramen ramp ran ranch random rang range rank rant rap rapid rare rarer rash raspy rat rate rather ratio ratty rave raven raw ray rayon rays razor reach react read ready real realize really realm reap rear rearm reason rebar rebel rebus rebut recall recap receipt receive recent recipe reckon record recover recur red reduce reed reef reel refer reflect reform refuge refuse regal regard region regret regular rehab reign rein reject rejoice relate relax relay release relic relief rely remain remark remedy remind remit remote remove renal rend renew rent repair repay repeat repel replace reply report request rerun rescue reserve reset resin resist resolve resort respect respond rest restore result retain retch retire retreat retro retry return reuse reveal revel revenge reverse review revive revue reward rhino rhyme rhythm rib ribbon rice rich rid riddle ride rider ridge rifle rift rig right rigid rigor rile rim ring rink rinse riot rip ripe ripen riper rise risen riser risk risky rite rival river rivet roach road roam roar roast rob robe robin robot rock rocket rocky rod rode rodeo roe rogue role roll romance roof room roomy roost rooster root rope rose rosy rot rouge rough round rouse rout route routine rove rover row rowdy rower royal rub rubber ruby ruddy rude ruder rug rugby ruin rule ruler rum rumba rumor rump run rune rung runner runt rupee rural ruse rush rust rusty rut rye sabre sac sack sacred sad saddle sadly safe safer safety sag saga sage said sail sailor saint sake salad salary sale sally salmon salon salsa salt salty salute salve salvo same sample sand sandal sandy sane saner sang sank sap sappy sash sassy sat satin satisfy sauce saucer saucy sauna sausage savage save saving savvy saw saws say scale scalp scaly scamp scan scant scar scarce scare scarf scarlet scary scatter scene scenery scent scheme scholar school science scoff scold scone scoop scoot scope score scorn scout scowl scrap scratch scream screen screw script scroll scrub scrum scuba sea seal seam sear search season seat second secret section secure sedan see seed seedy seek seem seen seep seize select self sell senate send senior sense sent sepia series serious servant serve service session set settle setup seven sever several severe sew sewer sewn shabby shack shade shadow shady shaft shake shaky shale shall shallow shalt shame shank shape shard share shark sharp shave shawl she shear shed sheen sheep sheer sheet sheik shelf shell shelter shied shield shift shin shine shiny ship shire shirk shirt shoal shock shoe shone shook shoot shop shore shorn short shot should shout shove show shower shown showy shred shrew shrimp shrine shrink shrub shrug shuck shunt shush shut shy shyly sick side siege sieve sift sigh sight sigma sign signal silence silent silk silky sill silly silt silver similar simple sin since sinew sing singe singer single sink sip sir sire siren sissy sister sit site six sixteen sixth sixty size sized skate sketch skew ski skid skier skiff skill skim skimp skin skip skirt skulk skull skunk sky slab slack slain slam slang slant slap slash slat slate slave slay sled sleek sleep sleet sleeve slept slew slice slick slid slide slight slim slime slimy sling slink slip slipper slit sloop slope slosh slot sloth slow slug slum slump slung slunk slur slurp slush sly slyly smack small smart smash smear smell smelt smile smirk smite smith smock smoke smoky smooth smote smug snack snag snail snake snap snare snarl snatch sneak sneer sneeze snide sniff snip snipe snob snoop snore snort snout snow snowy snuck snuff snug soak soap soapy soar sob sober soccer social society sock socket sod soda sofa soft soggy soil solar sold soldier sole solid solo solve some son sonar song sonic soon soot sop sore sorrow sorry sort soul sound soup sour source south sow sower sown soy spa space spade span spank spar spare spark sparrow spasm spat spawn speak speaker spear special species speck speech speed spell spelt spend spent sperm sphere spice spicy spider spied spiel spike spiky spill spilt spin spinach spine spiny spirit spit spite splash splat split spoil spoke sponge spoof spook spool spoon spore sport spot spouse spout spray spread spree sprig spring sprout spry spunk spur spurn spurt spy squad square squash squat squeeze squib stab stable stack staff stag stage staid stain stair stake stale stalk stall stamp stand stank star stare stark start starve stash state station statue stave stay stead steady steak steal steam steed steel steep steer stem step stern stew stick stiff still stilt sting stink stint stir stock stoic stoke stole stomach stomp stone stony stood stool stoop stop store stork storm story stout stove stow strain strand strange strap straw stray stream street stress stretch strict stride strike string strip stripe stroke strong strut stub stuck stud student studio study stuff stumble stump stun stung stunk stunt stupid sty style suave sub subject submit subtle suburb subway succeed success such sudden sue suffer sugar suggest suing suit suite sulk sulky sully sum sumac summer summit sun sung sunk sunny sunrise sunset super supper supply support suppose supreme sure surer surf surface surge surgeon survey survive sushi suspect swab swallow swami swamp swan swap swarm swash swat swath sway swear sweat sweater sweep sweet swell swept swift swill swim swine swing swirl swish switch swoon swoop sword swore sworn swung symbol symptom syrup system tab table tablet taboo tacit tack tackle tacky tact tad taffy tag tail tailor take taken taker tale talent talk tall tally talon tame tamer tan tang tango tangy tank tap tape taper tapir tar tardy target tarot tart task taste tasty tat tatty taunt tawny tax taxi tea teach teacher teak teal team tear teary tease teddy teem teeth tell temp temper temple tempo tempt ten tend tender tenet tennis tenor tense tent tenth tepee tepid term tern terra terrace terror terse test testy text than thank that thaw the theater thee theft their them theme then theory there these theta they thick thief thigh thin thing think third thirst thirty this thong thorn those thou though thought thread threat three threw thrill throat throb throne through throw thrum thud thug thumb thump thunder thus thy thyme tiara tibia tic tick ticket tidal tide tidy tie tied tier tiger tight tilde tile till tilt timber time timer timid tin tint tiny tip tipsy tire tired titan tithe title toad toast tobacco today toddy toe toil toilet token told toll tomato tomb ton tonal tone tongue tonic tonight too took tool toot tooth top topaz topic tops torch tore torn torso tort torus toss tot total totem touch tough tour tourist tout tow toward towel tower town toxic toxin toy trace track tract trade traffic tragedy trail train trait tram tramp trap trash travel trawl tray tread treat treaty tree trek tremble trend triad trial tribe trick tried trim trio trip tripe trite triumph trod troll troop trophy trot trouble trout trove truce truck true truer truly trump trumpet trunk truss trust truth try tryst tub tuba tubby tube tuber tuck tuft tug tulip tumble tumor tuna tune tunic tunnel turbo turf turkey turn turtle tusk tutor twang tweak tweed tweet twelve twenty twice twig twin twine twirl twist two tying type typical tyrant udder ugly ulcer ultra umbra unable uncle uncut under undergo undid undo undue unfair unfed unfit unhappy uniform unify union unique unit unite unity unknown unless unlike unload unlock until unto unusual upon upper upright upset upward urban urge urgent urine urn usage use used useful user usher using usual usurp utensil utility utter vacant vacuum vague vain vale valet valid valley valor value valve van vane vanish vanity vapor variety various vary vase vast vat vault vaunt veal vegan vehicle veil vein velvet vendor venom vent venture venue verb verge verse version verso verve very vessel vest vet veteran veto vex via vicar vice victim victory video vie view vigil vigor villa village vine vinegar vinyl viola violate violet violin viper viral virtue virus visa visible vision visit visitor visor vista vital vivid vixen vocal vodka vogue voice void voila volcano vole volt volume vomit vote voted voter vouch vow vowel voyage vying wacky wad wade wafer wag wage wager wagon wail waist wait waiter waive wake walk wall walnut waltz wand wander want war ward ware warm warmth warn warning warp warrant warrior wart warty wary was wash wasp waste watch water wave waver wavy wax waxen waxy way weak wealth wean weapon wear weary weather weave web wed wedding wedge weed weedy week weep weigh weight weird welcome welfare well welsh welt went wept were west western wet whack whale wharf what wheat wheel whelp when where whether which whiff while whim whine whiny whip whir whirl whisk whisper whistle white who whole whom whoop whose why wick wicked wide widen wider widow width wield wife wig wight wild will willing willow willy wilt wily wimpy win wince winch wind window windy wine wing wink winter wipe wire wiry wisdom wise wiser wish wisp wispy wit witch with within without witness witty wizard woe wok woke woken wolf woman womb women won wonder woo wood wooden woody wooer wool wooly woozy word wordy wore work worker world worm worn worry worse worship worst worth would wound wove woven wow wrack wrap wrath wreak wreck wren wrench wrest wrestle wring wrinkle wrist write writer wrong wrote wrung xenon yacht yak yam yank yap yard yarn yaw yawn year yearn yeast yell yellow yelp yen yes yet yew yield yoga yoke yolk you young your youth yucca yummy zap zeal zebra zen zero zest zesty zinc zip zone zoo zoom';

  var DICT = DICT_RAW.split(' ');
  var DICT_SET = {};
  DICT.forEach(function (w) { DICT_SET[w] = 1; });

  function counts(s) { var m = {}, i; for (i = 0; i < s.length; i++) m[s[i]] = (m[s[i]] || 0) + 1; return m; }
  function spellable(w, wc) { var c = counts(w), k; for (k in c) if ((wc[k] || 0) < c[k]) return false; return true; }
  function hashStr(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function mulberry32(a) { return function () { a = (a + 0x6D2B79F5) | 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function parse(raw, meta) {
    var parts = raw.split('|');
    var wheel = parts[0];
    var words = parts[1].split(';').map(function (t) { var a = t.split(','); return { w: a[0], r: +a[1], c: +a[2], d: a[3] }; });
    var wc = counts(wheel.toLowerCase());
    var targets = {};
    words.forEach(function (p) { targets[p.w.toLowerCase()] = 1; });
    var bonus = DICT.filter(function (w) { return w.length >= 3 && !targets[w] && spellable(w, wc); }).map(function (w) { return w.toUpperCase(); });
    var rows = 0, cols = 0;
    words.forEach(function (p) {
      rows = Math.max(rows, p.d === 'v' ? p.r + p.w.length : p.r + 1);
      cols = Math.max(cols, p.d === 'h' ? p.c + p.w.length : p.c + 1);
    });
    var lv = { wheel: wheel, words: words, bonus: bonus, rows: rows, cols: cols };
    for (var k in meta) lv[k] = meta[k];
    return lv;
  }

  var LEVELS = RAW.map(function (raw, i) {
    return parse(raw, { index: i + 1, chapter: Math.min(5, Math.floor(i / 25)) });
  });
  var DAILY = RAW_DAILY.map(function (raw, i) { return parse(raw, { dailyIndex: i }); });

  function utcDateStr(d) { d = d || new Date(); return d.toISOString().slice(0, 10); }

  // Deterministic UTC daily: same puzzle for every player on a given UTC date.
  function dailyFor(dateStr) {
    dateStr = dateStr || utcDateStr();
    var dayNum = Math.floor(Date.parse(dateStr + 'T00:00:00Z') / 86400000);
    var order = [];
    for (var i = 0; i < DAILY.length; i++) order.push(i);
    var rng = mulberry32(hashStr('word-forge|daily-order'));
    for (var j = order.length - 1; j > 0; j--) { var q = Math.floor(rng() * (j + 1)); var t = order[j]; order[j] = order[q]; order[q] = t; }
    var pick = order[((dayNum % DAILY.length) + DAILY.length) % DAILY.length];
    var src = DAILY[pick];
    return { wheel: src.wheel, words: src.words, bonus: src.bonus, rows: src.rows, cols: src.cols, date: dateStr, mode: 'daily', chapter: pick % 6 };
  }

  // Endless Master Shuffle after level 150: seeded pick from the later chapters.
  function endlessFor(n) {
    var rng = mulberry32(hashStr('word-forge|endless|' + n));
    var pool = LEVELS.slice(75);
    var src = pool[Math.floor(rng() * pool.length)];
    var words = src.words.map(function (p) { return { w: p.w, r: p.r, c: p.c, d: p.d }; });
    return { wheel: src.wheel, words: words, bonus: src.bonus, rows: src.rows, cols: src.cols, index: n, chapter: 5, mode: 'endless', source: src.index };
  }

  window.WordForgeLevels = {
    CHAPTERS: CHAPTERS,
    LEVELS: LEVELS,
    DAILY: DAILY,
    DICT: DICT,
    isWord: function (w) { return !!DICT_SET[String(w).toLowerCase()]; },
    counts: counts,
    spellable: spellable,
    dailyFor: dailyFor,
    endlessFor: endlessFor,
    utcDateStr: utcDateStr,
    get: function (n) { return n <= LEVELS.length ? LEVELS[n - 1] : endlessFor(n); }
  };
})();
