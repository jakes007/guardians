import test from 'node:test';
import assert from 'node:assert/strict';
import {capitalizeFinanceDescription as cap} from '../lib/finance-description.ts';
const examples=[
 ['club supplies','Club supplies'],
 ['  board repairs. paid cash! receipt attached? yes.','  Board repairs. Paid cash! Receipt attached? Yes.'],
 ['"weekly expenses." paid in cash','"Weekly expenses." Paid in cash'],
 ['électricité. réparations','Électricité. Réparations'],
 ['mr. Smith','Mr. Smith'],
 ['e.g. replacement flights','e.g. replacement flights'],
 ['iPhone charger. eWallet receipt','iPhone charger. eWallet receipt'],
 ['https://example.com/pay?ref=abc invoice','https://example.com/pay?ref=abc invoice'],
 ['www.example.com/abc. paid','www.example.com/abc. paid'],
 ['john@example.com invoice','john@example.com invoice'],
 ['ref: abc123. receipt','ref: abc123. receipt'],
 ['abc-123 purchase. VAT included','abc-123 purchase. VAT included'],
 ['EFT PO-234. credit','EFT PO-234. credit'],
 ['2026 fees','2026 Fees'],
 ['repair.\n  paid cash','Repair.\n  Paid cash'],
 ['Already Correct. iPad accessories','Already Correct. iPad accessories'],
 ['','']
];
test('capitalizes unambiguous lowercase finance sentences without changing URLs, reference codes, names or mixed case',()=>{
 for(const [input,expected] of examples){assert.equal(cap(input),expected,input);assert.equal(cap(expected),expected,'idempotent: '+expected);assert.equal(cap(input).length,input.length);}
});
