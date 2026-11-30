import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

// Tables are listed in foreign-key order and columns in the dump's order.
const tables = {
  lottery_types: 'id name category',
  shops: 'id name contact_number address active',
  users: 'username gmail password',
  daily_notes: 'date note',
  daily_orders: 'id date lottery_type_id quantity',
  daily_profit: 'id date kumara_profit manager_profit',
  daily_records: 'id shop_id date price_per_lottery lottery_quantity total_worth cash_given got_tickets_total_price nlb dlb nlb_total_price dlb_total_price equality_check special_lotteries_note faulty step faulty_total_price completed balanced',
  distribution_rules: 'rule_id shop_id lottery_id date day_type quantity',
  loan_records: 'id shop_id amount payment_date notes created_at',
  ordering_notes: 'id shop_id note_date message is_read created_at updated_at',
  orders: 'id shop_id lottery_type_id quantity',
};
const tick = String.fromCharCode(96);
const createTable = new RegExp('^CREATE TABLE ' + tick + '(\\w+)' + tick + ' \\(\\n([\\s\\S]*?)^\\) ENGINE=([^\\n]*);', 'gm');
const columnName = new RegExp('^\\s+' + tick + '(\\w+)' + tick + ' ', 'gm');
const insertInto = new RegExp('^INSERT INTO ' + tick + '(\\w+)' + tick + ' VALUES ');
const mysqlValue = /'(?:\\[\s\S]|''|[^'\\])*'|NULL|[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const mysqlEscape = { b: '\b', n: '\n', r: '\r', t: '\t', Z: '\x1a', '%': '\\%', _: '\\_' };

function postgresValue(token, location) {
  if (!token.startsWith("'")) return token;
  const value = token.slice(1, -1).replace(/''|\\([\s\S])/g, (_match, escaped) => {
    if (escaped === '0') throw new Error(`${location} contains a NUL byte, which Postgres cannot store in text.`);
    return escaped === undefined ? "'" : mysqlEscape[escaped] ?? escaped;
  });
  return "E'" + value.replace(/['\\\u0000-\u001f]/g, (char) => {
    if (char === "'") return "''";
    if (char === '\\') return '\\\\';
    return '\\x' + char.charCodeAt(0).toString(16).padStart(2, '0');
  }) + "'";
}

function parseValues(line, start, columnCount, location) {
  const rows = [];
  let cursor = start;
  const skipSpace = () => { while (line[cursor] === ' ' || line[cursor] === '\t') cursor++; };
  const requireChar = (char) => {
    skipSpace();
    if (line[cursor++] !== char) throw new Error(`Unsupported INSERT syntax at ${location}.`);
  };

  do {
    requireChar('(');
    const values = [];
    for (let column = 0; column < columnCount; column++) {
      if (column) requireChar(',');
      skipSpace();
      mysqlValue.lastIndex = cursor;
      const match = mysqlValue.exec(line);
      if (!match) throw new Error(`Unsupported value at ${location}.`);
      values.push(postgresValue(match[0], location));
      cursor = mysqlValue.lastIndex;
    }
    requireChar(')');
    rows.push('(' + values.join(', ') + ')');
    skipSpace();
    if (line[cursor] !== ',') break;
    cursor++;
  } while (true);

  requireChar(';');
  skipSpace();
  if (cursor !== line.length) throw new Error(`Unexpected content after INSERT at ${location}.`);
  return rows;
}

async function convert(sourceFile, outputFile) {
  const bytes = await readFile(sourceFile);
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n/g, '\n');
  if (!/^-- MySQL dump /m.test(source) || !/^-- Dump completed on /m.test(source)) {
    throw new Error('Use a completed mysqldump export.');
  }
  const definitions = new Map();
  for (const [, name, columns, options] of source.matchAll(createTable)) {
    if (!Object.hasOwn(tables, name) || definitions.has(name)) throw new Error('The dump contains an unexpected table definition.');
    const names = [...columns.matchAll(columnName)].map((match) => match[1]);
    if (names.join(' ') !== tables[name]) throw new Error(`Unexpected columns in ${name}.`);
    const identity = columns.split('\n').find((line) => line.includes(' AUTO_INCREMENT'));
    definitions.set(name, {
      identity: identity ? names[0] : null,
      nextId: options.match(/\bAUTO_INCREMENT=(\d+)/)?.[1] ?? '1',
      rows: [],
    });
  }
  if (definitions.size !== Object.keys(tables).length) throw new Error('The dump does not contain the expected Lottery tables.');
  if (/^(?:(?:CREATE|ALTER|DROP)\s+(?:DATABASE|SCHEMA|VIEW|TRIGGER|PROCEDURE|FUNCTION|EVENT)|DELIMITER)\b/im.test(source)) {
    throw new Error('The dump contains extra database objects. Review its structure before converting.');
  }

  for (const [index, line] of source.split('\n').entries()) {
    if (!/^\s*(?:INSERT|REPLACE|LOAD DATA)\b/i.test(line)) continue;
    const statement = line.match(insertInto);
    const table = statement && definitions.get(statement[1]);
    if (!table) throw new Error(`Unsupported data statement at line ${index + 1}.`);
    table.rows.push(...parseValues(line, statement[0].length, tables[statement[1]].split(' ').length, `${statement[1]} line ${index + 1}`));
  }

  const schema = await readFile(new URL('../sql/supabase/schema.sql', import.meta.url), 'utf8');
  const sql = [
    '-- Local migration snapshot. Contains private data, including password hashes.',
    'BEGIN;',
    "SET LOCAL TIME ZONE 'UTC';",
    schema.trimEnd(),
  ];
  const counts = [];
  for (const name of Object.keys(tables)) {
    const { rows, identity, nextId } = definitions.get(name);
    const columns = tables[name].split(' ').join(', ');
    for (let start = 0; start < rows.length; start += 150) {
      sql.push(`INSERT INTO lottery.${name} (${columns}) VALUES\n${rows.slice(start, start + 150).join(',\n')};`);
    }
    if (identity) sql.push(`ALTER TABLE lottery.${name} ALTER COLUMN ${identity} RESTART WITH ${nextId};`);
    counts.push([name, rows.length]);
  }
  sql.push('DO $verify$\nBEGIN');
  for (const [name, count] of counts) {
    sql.push(`    IF (SELECT count(*) FROM lottery.${name}) <> ${count} THEN\n        RAISE EXCEPTION 'Unexpected row count for lottery.${name}';\n    END IF;`);
  }
  sql.push('END;\n$verify$;', 'COMMIT;', '');
  await mkdir(dirname(outputFile), { recursive: true });
  await writeFile(outputFile, sql.join('\n'), { flag: 'wx' });
  console.table(Object.fromEntries(counts));
}

const [, , source, destination] = process.argv;
if (!source || !destination || process.argv.length !== 4) {
  console.error('Usage: node lottery/scripts/convert-mysql-dump.mjs INPUT.sql OUTPUT.sql');
  process.exitCode = 1;
} else {
  try {
    await convert(resolve(source), resolve(destination));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
