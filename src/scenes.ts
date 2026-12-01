// Trajectory plates for each sector, drawn in a 1200 x 460 chart space.
export type Body = { x: number; y: number; r: number; name: string };
export type Scene = { path: string; origin: Body; dest: Body; decor: 'earth' | 'moon' | 'belt' | 'jupiter' | 'europa' | 'helio'; plate: string };

export const SCENES: Record<string, Scene> = {
  'SEC-01': {
    path: 'M 300 330 C 430 150, 760 70, 1060 150',
    origin: { x: 200, y: 690, r: 400, name: 'EARTH' },
    dest: { x: 1090, y: 160, r: 16, name: 'PARKING ORBIT 410 KM' },
    decor: 'earth', plate: 'PLATE I',
  },
  'SEC-02': {
    path: 'M 222 288 C 460 430, 790 30, 1000 162',
    origin: { x: 160, y: 300, r: 62, name: 'EARTH' },
    dest: { x: 1050, y: 170, r: 40, name: 'LUNA' },
    decor: 'moon', plate: 'PLATE II',
  },
  'SEC-03': {
    path: 'M 152 248 C 400 40, 640 440, 990 292',
    origin: { x: 120, y: 250, r: 28, name: 'MARS' },
    dest: { x: 1020, y: 300, r: 22, name: '4 VESTA' },
    decor: 'belt', plate: 'PLATE III',
  },
  'SEC-04': {
    path: 'M 140 130 C 400 70, 640 430, 880 262',
    origin: { x: 115, y: 132, r: 14, name: 'TRANSFER NODE' },
    dest: { x: 1085, y: 235, r: 175, name: 'JUPITER' },
    decor: 'jupiter', plate: 'PLATE IV',
  },
  'SEC-05': {
    path: 'M 142 118 C 430 110, 690 410, 912 330',
    origin: { x: 118, y: 116, r: 12, name: 'JOVIAN ORBIT' },
    dest: { x: 985, y: 330, r: 72, name: 'EUROPA' },
    decor: 'europa', plate: 'PLATE V',
  },
  'SEC-06': {
    path: 'M 150 232 C 420 190, 790 280, 1130 214',
    origin: { x: 60, y: 232, r: 56, name: 'SOL' },
    dest: { x: 1140, y: 214, r: 6, name: 'HELIOPAUSE' },
    decor: 'helio', plate: 'PLATE VI',
  },
};
export const sceneFor = (code: string) => SCENES[code] ?? SCENES['SEC-01'];
