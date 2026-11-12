/** Formula engine: arithmetic, aggregates, ranges, cross-sheet refs, and visible errors. */
import assert from 'node:assert/strict'
import { computeSheet, computeWorkbook, displayValue, evaluateFormula } from '../lib/formula.js'

let passed = 0
function check(label, actual, expected) {
  assert.equal(actual, expected, `${label}: ${JSON.stringify(actual)} !== ${JSON.stringify(expected)}`)
  passed += 1
  console.log(`ok ${passed} - ${label}`)
}

check('literal addition', evaluateFormula('1+2', () => ({ value: 0, blank: true })), 3)
check('precedence * over +', evaluateFormula('1+2*3', () => ({ blank: true })), 7)
check('parentheses', evaluateFormula('(1+2)*3', () => ({ blank: true })), 9)
check('power', evaluateFormula('2^3+1', () => ({ blank: true })), 9)
check('unary minus', evaluateFormula('-3+5', () => ({ blank: true })), 2)

const sheet = {
  id: 's1',
  name: 'Sheet1',
  columns: 8,
  rows: 10,
  cells: {
    A1: { v: '10' },
    A2: { v: '20' },
    A3: { f: 'SUM(A1:A2)' },
    A4: { f: 'AVERAGE(A1:A2)' },
    A5: { f: 'COUNT(A1:A2)' },
    A6: { f: 'A1*2+1' },
    B1: { f: 'A3/A1' },
    B2: { f: 'MIN(A1:A2)+MAX(A1:A2)' },
    C1: { f: '1/0' },
    C2: { f: 'A1+"x"' },
    D1: { f: 'SUM(A1:A2)+SUM(A1:A2)*0.1' },
    E1: { f: 'F1' },
    F1: { f: 'E1' },
    G1: { v: 'hello' },
    H1: { f: 'A1+A10' },
    H2: { f: 'SUM(A7:A9)' },
    A7: { v: '10' },
    A8: { v: 'hello' },
    A9: { v: '20' },
  },
}

let values = computeSheet(sheet)
check('SUM', values.A3, 30)
check('AVERAGE', values.A4, 15)
check('COUNT', values.A5, 2)
check('arithmetic precedence with cell refs', values.A6, 21)
check('cell reference division', values.B1, 3)
check('MIN+MAX', values.B2, 30)
check('nested aggregates', values.D1, 33)
check('divide by zero', values.C1, '#DIV/0!')
check('text in arithmetic', values.C2, '#VALUE!')
check('cycle detection E1', values.E1, '#CYCLE!')
check('cycle detection F1', values.F1, '#CYCLE!')
check('plain text', values.G1, 'hello')
check('blank cell arithmetic is zero', values.H1, 10)
check('SUM ignores text in the range/args', values.H2, 30)

sheet.cells.A1 = { v: '15' }
values = computeSheet(sheet)
check('recalculation after edit: SUM follows A1', values.A3, 35)
check('recalculation after edit: dependent B1', values.B1, 35 / 15)
check('recalculation after edit: A6', values.A6, 31)

const workbook = {
  sheets: [
    {
      id: 's1',
      name: '预算',
      cells: { C2: { v: '8000' }, C3: { v: '3000' }, C4: { f: 'SUM(C2:C3)' } },
    },
    {
      id: 's2',
      name: '汇总',
      cells: {
        A1: { f: '预算!C4' },
        A2: { f: "预算!C2" },
        A3: { f: 'SUM(预算!C2:C3)' },
        A4: { f: 'Missing!A1' },
      },
    },
  ],
}
const book = computeWorkbook(workbook)
check('cross-sheet single ref', book.s2.A1, 11000)
check('cross-sheet another cell', book.s2.A2, 8000)
check('cross-sheet range SUM(预算!C2:C3)', book.s2.A3, 11000)
check('missing sheet is #REF!', book.s2.A4, '#REF!')

const quoted = computeWorkbook({
  sheets: [
    { id: 's1', name: 'Q1 Budget', cells: { B1: { v: '42' } } },
    { id: 's2', name: 'Summary', cells: { A1: { f: "'Q1 Budget'!B1*2" } } },
  ],
})
check('quoted sheet name with space', quoted.s2.A1, 84)

check('percent display', displayValue(0.156, { format: 'percent' }), '15.6%')
check('currency display', displayValue(12, { format: 'currency' }), '¥12.00')
check('default rounded display', displayValue(3.1415926), '3.141593')

// ── extended function library ──
const lib = {
  id: 'sx', name: 'Data', columns: 8, rows: 12,
  cells: {
    A1: { v: 'East' }, B1: { v: '10' }, C1: { v: '2026-01-15' },
    A2: { v: 'West' }, B2: { v: '25' }, C2: { v: '2026-03-01' },
    A3: { v: 'East' }, B3: { v: '5' },  C3: { v: '2026-02-10' },
    A4: { v: 'North' }, B4: { v: '40' },
    D1: { v: 'TRUE' },
  },
}
const run = (formula) => {
  const s = { ...lib, cells: { ...lib.cells, Z1: { f: formula } } }
  return computeSheet(s).Z1
}
check('IF true branch', run('IF(B1>5,"big","small")'), 'big')
check('IF lazy: untaken branch error is ignored', run('IF(TRUE,1,1/0)'), 1)
check('IFERROR', run('IFERROR(1/0,"n/a")'), 'n/a')
check('comparison <>', run('B1<>B2'), true)
check('string concat &', run('A1&"-"&B1'), 'East-10')
check('percent postfix', run('50%+1'), 1.5)
check('SUMIF', run('SUMIF(A1:A4,"East",B1:B4)'), 15)
check('SUMIF operator criteria', run('SUMIF(B1:B4,">9")'), 75)
check('COUNTIF', run('COUNTIF(A1:A4,"East")'), 2)
check('COUNTIF wildcard', run('COUNTIF(A1:A4,"*st")'), 3)
check('AVERAGEIF', run('AVERAGEIF(A1:A4,"East",B1:B4)'), 7.5)
check('SUMIFS two criteria', run('SUMIFS(B1:B4,A1:A4,"East",B1:B4,">5")'), 10)
check('COUNTIFS', run('COUNTIFS(A1:A4,"East",B1:B4,"<=10")'), 2)
check('ROUND', run('ROUND(3.14159,2)'), 3.14)
check('ROUND negative digits', run('ROUND(1234,-2)'), 1200)
check('ABS/MOD', run('ABS(-3)+MOD(10,3)'), 4)
check('VLOOKUP exact', run('VLOOKUP("West",A1:B4,2,FALSE)'), 25)
check('VLOOKUP miss is #N/A', run('VLOOKUP("South",A1:B4,2,FALSE)'), '#N/A')
check('INDEX/MATCH', run('INDEX(B1:B4,MATCH("North",A1:A4,0))'), 40)
check('XLOOKUP', run('XLOOKUP("East",A1:A4,B1:B4)'), 10)
check('LEFT/UPPER', run('UPPER(LEFT(A4,3))'), 'NOR')
check('LEN/TRIM', run('LEN(TRIM("  a  b "))'), 3)
check('SUBSTITUTE', run('SUBSTITUTE("a-b-c","-","+")'), 'a+b+c')
check('TEXTJOIN', run('TEXTJOIN(",",TRUE,A1:A3)'), 'East,West,East')
check('CONCAT range', run('CONCAT(A1,A2)'), 'EastWest')
check('TEXT number', run('TEXT(1234.5,"#,##0.00")'), '1,234.50')
check('TEXT percent', run('TEXT(0.256,"0.0%")'), '25.6%')
check('DATE/YEAR/MONTH', run('YEAR(DATE(2026,3,9))*100+MONTH(DATE(2026,3,9))'), 202603)
check('date text → DAY', run('DAY(C2)'), 1)
check('DAYS', run('DAYS(C2,C1)'), 45)
check('TEXT date', run('TEXT(DATE(2026,3,9),"yyyy-mm-dd")'), '2026-03-09')
check('EOMONTH', run('TEXT(EOMONTH(C1,1),"yyyy-mm-dd")'), '2026-02-28')
check('DATEDIF months', run('DATEDIF(C1,C2,"M")'), 1)
check('AND/OR/NOT', run('AND(B1>1,OR(B2<1,NOT(B3>10)))'), true)
check('checkbox TRUE cell in IF', run('IF(D1,"done","todo")'), 'done')
check('IFS', run('IFS(B1>20,"a",B1>5,"b",TRUE,"c")'), 'b')
check('SWITCH', run('SWITCH(A2,"East",1,"West",2,0)'), 2)
check('CHOOSE', run('CHOOSE(2,"x","y","z")'), 'y')
check('MEDIAN', run('MEDIAN(B1:B4)'), 17.5)
check('LARGE', run('LARGE(B1:B4,2)'), 25)
check('RANK', run('RANK(B2,B1:B4)'), 2)
check('STDEV.P', Math.round(run('STDEV.P(B1:B4)') * 1000) / 1000, 13.693)
check('SUMPRODUCT', run('SUMPRODUCT(B1:B3,B1:B3)'), 750)
check('COUNTA', run('COUNTA(A1:A4)'), 4)
check('COUNTBLANK', run('COUNTBLANK(A1:A6)'), 2)
check('MAXIFS', run('MAXIFS(B1:B4,A1:A4,"East")'), 10)
check('unknown function is #NAME?', run('FOO(1)'), '#NAME?')
check('bad syntax is #ERROR!', run('1+'), '#ERROR!')
check('negative power precedence', run('-2^2'), 4)
check('LOG/POWER/SQRT', run('SQRT(POWER(3,2)+16)'), 5)
check('ISBLANK', run('ISBLANK(Z9)'), true)
check('boolean display', displayValue(true), 'TRUE')
check('date format display', displayValue(46037, { format: 'date' }), '2026-01-15')

console.log(`\n${passed} checks passed.`)
