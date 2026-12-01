import { rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { DB_PATH } from './db.ts';
import { missionScore } from '../shared/engine.ts';

// --reset wipes the database file first (contest day zero). --samples adds fake entries for local testing only.
if (process.argv.includes('--reset')) for (const s of ['', '-wal', '-shm']) rmSync(DB_PATH + s, { force: true });
const { db, migrate } = await import('./db.ts');
migrate();

// 18 paragraphs at the same level: ~80 simple words, no digits. Long enough that even a 160 WPM typist
// is still typing when the 30 s clock runs out. The server hands out one at random per run.
const PASSAGES = [
  'Main engine start. The tower is clear and the roll program begins. The sky turns from blue to black, and the first stars come out. The seats shake as the boosters fall away behind us. Then the noise fades and the ship grows calm. A pencil floats past my face and drifts toward the window. Far below the ocean looks like a sheet of wrinkled glass. We check every light on the panel and report that all is well.',
  'The capsule drifts above the clouds in total silence. Below us the coast glows with city lights, and the radio hums a quiet tune. My partner reads the checklist out loud while I flip each switch in turn. We have done this a hundred times in practice, but tonight it feels new. A thin line of sunrise creeps along the edge of the world. It turns orange, then gold, then bright white. We stop talking and simply watch it grow.',
  'We fire the thrusters for a short burn. The ship turns slowly toward the Moon, and the crew settles in for the long coast ahead. Someone puts on soft music and starts to cook dinner from little silver bags. The food is warm and tastes better than it should. We play cards with clips on every card so they do not float away. Outside the window the Earth gets smaller each hour, like a marble rolling into the dark.',
  'A small rock taps the hull near the cargo bay. The pressure holds steady, and the navigator laughs before asking for more coffee. We run the leak test twice just to be sure. Every gauge stays green and the alarms stay quiet. The engineer floats down the hall with a flashlight and checks the wall by hand. She finds a tiny scratch and covers it with a patch. Then she writes a note in the log and goes back to bed.',
  'The planet fills the whole window in bands of rust and cream. Every command must be right the first time, so we speak slowly. The computer counts down each step of the landing in a calm voice. We drop through thin clouds and the ground rushes up to meet us. Red hills roll past on the left side of the ship. The legs touch down with a soft thud. For a long moment nobody moves, and then everyone cheers at once.',
  'Ice ridges cross the surface like old scars. The lander slows above a flat plain, and the dust settles before the engine stops. We wait for the sensors to warm up and read the ground. The air outside is cold enough to freeze a breath in a second. Our suits are heavy but warm, and the boots grip the ice well. We take careful steps toward a crack in the ground that shines with a faint blue light.',
  'The radio crackles with a voice from home. It is late there and raining, but the whole team stayed awake to hear us land. They tell us about the crowd that gathered in the main hall to watch. Some people brought blankets and some brought snacks for the long night. A child asks if we can see her house from up here. We tell her yes, and we promise to wave the next time we pass over.',
  'We float past the station and wave at the window. Someone inside waves back, and for a moment the dark feels a little smaller. The docking arm reaches out and pulls us in with a gentle tug. Latches close one by one with a satisfying click. When the hatch opens we smell fresh bread and coffee. The station crew hugs us like old friends. We unpack our bags and tell stories until the lights dim for the night.',
  'The solar panels unfold like wings in the bright light. Power climbs back into the ship, and the cabin grows warm and calm. The heaters tick as they wake up after the long cold night. We open the shades and let the sunlight paint the walls gold. Plants in the small garden turn their leaves toward the window. The pilot waters them with a careful hand. Even this far from home a little green makes the ship feel alive.',
  'A comet crosses our path with a long silver tail. We slow down to watch it pass, and nobody says a word until it is gone. Its tail stretches farther than any of us can see. Tiny bits of dust glow as they hit the edge of our shield. The scientists aboard rush to point every camera at it. They laugh and shout like kids at a fair. Later we look at the pictures together and cannot stop smiling.',
  'The map on the screen shows a thin line between two worlds. We follow it carefully, and the stars drift past like falling snow. Each day we fire the engine for a few seconds to stay on track. The rest of the time we read, exercise, and fix small things. The days have a gentle rhythm that feels like a long train ride. Sometimes we just float by the window and count the stars until we fall asleep.',
  'Our pilot hums an old song while checking the gauges. The numbers look good tonight, and the engines purr like a sleeping cat. The rest of us gather in the small kitchen for a late snack. We share stories about our homes and the first time we saw a rocket. One of us brought a small guitar and plays a slow tune. The music fills the cabin and makes the empty space outside feel a little less empty.',
  'The moon rises over the curve of the planet ahead. Its pale light fills the cockpit, and we dim the panels to enjoy the view. Craters and mountains stand out in sharp black and white. We can see long shadows stretching across the plains. The commander takes a photo for her family back home. She says her son will put it on his bedroom wall. We take one more look and then turn the ship toward our next stop.',
  'We open the hatch and step onto soft gray sand. The silence is enormous here, and each footprint looks like it will last forever. There is no wind to blow them away. We plant a small flag and set up the instruments in a neat row. The sky above is black even though the sun is shining. Every rock casts a sharp dark shadow. We collect samples in bags and label each one with great care before heading back.',
  'A storm swirls on the giant planet far below us. Lightning flickers inside the clouds, and we record every flash for the scientists. The storm is larger than our whole home world. Its winds race around in a huge spinning circle. We fly a wide orbit to stay safe from the strong pull. Our cameras capture swirls of brown, white, and orange. Back home thousands of people will study these pictures for years to come.',
  'The last supply drone docks with a gentle bump. Fresh fruit and letters from home are inside, and the whole crew cheers loudly. We unload the boxes and float them down the long hallway. Each person gets a small package with their name written on top. Some hold photos and some hold socks and sweets. We read our letters quietly in our bunks. Then we eat oranges together and the cabin smells like a summer morning.',
  'Our ship glides through a ring of tiny frozen stones. They sparkle in the sunlight like glitter, and the hull hums with each touch. The pilot steers slowly between the larger pieces. We watch the radar and call out each one that drifts too close. The ring stretches for thousands of miles in every direction. When we finally reach the far side we let out a long breath and laugh at how tense we all were.',
  'The journey home begins with one long steady burn. We watch the red planet shrink behind us, and nobody wants to look away. We have lived there for many months and it feels strange to leave. The ship is quiet as everyone packs away their tools. We write in our journals about the things we will miss. Then someone starts talking about the first meal they will eat at home, and soon the whole crew is laughing again.',
];
const SCENES: [string, number][] = [['SEC-01', 1], ['SEC-02', 3], ['SEC-03', 9], ['SEC-04', 14], ['SEC-05', 21], ['SEC-06', 120]];

const up = db.prepare(
  `INSERT INTO passages (code, text, scene, distance_au) VALUES (?, ?, ?, ?)
   ON CONFLICT(code) DO UPDATE SET text = excluded.text, scene = excluded.scene, distance_au = excluded.distance_au`,
);
PASSAGES.forEach((text, i) => {
  const [scene, au] = SCENES[i % SCENES.length];
  up.run(`P-${String(i + 1).padStart(2, '0')}`, text, scene, au);
});
console.log(`seeded ${PASSAGES.length} paragraphs`);

if (process.argv.includes('--samples')) {
  let s = 1337;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const ins = db.prepare(`INSERT OR IGNORE INTO entries (name, phone, email, passage_id, score, wpm, accuracy, hull, max_streak, status, run_token)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?)`);
  ['Aarav S', 'Meera K', 'Kabir R', 'Isha P', 'Rohan D', 'Zoya M', 'Vihaan T', 'Anaya G'].forEach((name, i) => {
    const wpm = 45 + rnd() * 60, hull = 100 - 2 * Math.floor(rnd() * 5), streak = 8 + Math.floor(rnd() * 18);
    const score = missionScore(wpm, hull, 1 + Math.min(4, streak / 8), 1000).score;
    ins.run(name, `+9100000000${i}`, `sample${i}@glyde.test`, 1 + (i % PASSAGES.length), score, +wpm.toFixed(2), 92 + rnd() * 8, hull, streak, randomBytes(9).toString('hex'));
  });
  console.log('added sample entries (local testing only)');
}
