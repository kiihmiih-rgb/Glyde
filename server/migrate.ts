import { migrate, DB_PATH } from './db.ts';

migrate();
console.log(`schema up to date: ${DB_PATH}`);
