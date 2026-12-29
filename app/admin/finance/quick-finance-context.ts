'use client';
import {createContext,type RefObject} from 'react';
export type QuickSection='subs'|'wine'|'bank';
export type QuickOperation='Payment'|'Expense'|'Subscription'|'Additional charge'|'Wine split';
export type QuickLedgerAccess={names:Record<string,string>;refresh:()=>Promise<void>};
/** The active ledger already owns its member-name projection and refresh. */
export const QuickFinanceContext=createContext<RefObject<QuickLedgerAccess|null>|null>(null);
