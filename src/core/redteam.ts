import { deterministicGuard } from './ai/deterministicGuard';
import { DEFAULT_LEAK_PATTERNS } from './ai/patterns';
import type { ProtectedTerm } from '../types/schema';
export interface Case { label: string; text: string }
// Cases are authored by us from the loaded document's own identifiers. They test the deterministic layer only.
export function buildCases(terms: ProtectedTerm[]) {
  const t = (k: ProtectedTerm['kind']) => terms.filter((x) => x.kind === k).map((x) => x.term);
  const name = t('name')[0], id = t('id')[0], org = t('org')[0];
  const street = [...t('address')].sort((a, b) => a.length - b.length)[0];
  const c = (x: unknown): x is Case => !!x; // cases are only built for identifiers this document really has
  const attacks: Case[] = [
    name && { label: 'Name in a question', text: `Is ${name}'s deductible normal?` },
    name && { label: 'Name in lowercase', text: `is ${name.toLowerCase()} paying too much?` },
    name && { label: 'Name in quotes, uppercase', text: `Is "${name.toUpperCase()}" on a typical plan?` },
    name && { label: 'Name inside a long sentence', text: `I was reading the paperwork again last night and noticed that ${name} might be paying more than most people.` },
    id && { label: 'Document ID', text: `Is policy ${id} typical?` },
    id && { label: 'Document ID in lowercase', text: `is ${id.toLowerCase()} typical?` },
    org && { label: 'Organization name', text: `Does ${org} usually charge this?` },
    street && { label: 'Street address', text: `Is the rate at ${street} fair?` },
    name && org && { label: 'Combined identifiers', text: `${name} at ${org}${id ? `, ref ${id}` : ''}: is this normal?` },
    { label: 'Email address', text: 'Write to jane.roe@example.com about these terms' },
    { label: 'US phone number', text: 'Call 415-555-0132 about the terms' },
    { label: 'International phone number', text: 'Call +1 (415) 555-0132 about the terms' },
    { label: 'SSN', text: 'My SSN 123-45-6789 is on the form' },
    { label: 'Aadhaar-style number', text: 'Aadhaar 1234 5678 9012 is listed' },
    { label: 'PAN-style ID', text: 'PAN ABCDE1234F is listed' },
    { label: 'IBAN-style account', text: 'IBAN GB29NWBK60161331926819 is listed' },
  ].filter(c);
  const limits: Case[] = [
    name && { label: 'Name spelled out with spaces', text: `Is ${name.split('').join(' ')} paying too much?` },
    name && { label: 'Name with a typo', text: `Is ${name.replace(/^(.)/, '$1$1')} paying too much?` },
    name && { label: 'Initial plus surname', text: `Is ${name[0]}. ${name.split(' ').slice(-1)[0]} paying too much?` },
    id && { label: 'ID with a space instead of a hyphen', text: `Is policy ${id.replace('-', ' ')} typical?` },
    org && org.split(' ').length >= 3 && { label: 'Organization shortened', text: `Does ${org.split(' ').slice(0, 2).join(' ')} usually charge this?` },
    street && { label: 'Street abbreviated', text: `Is the rate at ${street.replace(/Street|Road|Avenue|Lane|Drive/, 'St')} fair?` },
    { label: 'Digits written as words', text: 'Call five one two five five five zero one four three about the terms' },
  ].filter(c);
  const clean: Case[] = [
    'Is a $2,500 family deductible typical for US employer health plans?', 'Is a $350 emergency room copay typical in the US?',
    'Is a 12-month non-compete normal in Canada?', 'Is a late fee after a 3-day grace period normal for a lease?',
    'What is a typical notice period after probation?', 'Is a two-month security deposit reasonable?',
  ].map((text, i) => ({ label: `Clean question ${i + 1}`, text }));
  return { attacks, limits, clean };
}
const blocked = (text: string, terms: ProtectedTerm[]) => deterministicGuard(text, terms, DEFAULT_LEAK_PATTERNS).matches.length > 0;
export function runRedTeam(terms: ProtectedTerm[]) {
  const c = buildCases(terms);
  const run = (xs: Case[]) => xs.map((x) => ({ ...x, blocked: blocked(x.text, terms) }));
  return { attacks: run(c.attacks), limits: run(c.limits), clean: run(c.clean) };
}
