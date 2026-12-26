import { save, commit } from "./save.ts";
import { CARS } from "../sim/car.ts";

// Things that cost real money. The game only talks to a Shop: which shop (Google Play, a licence key, ...) is decided by whoever calls setShop().
// Without a shop nothing is charged and nothing pretends to be for sale: the store says that buying opens later.
export interface Item { id: string; name: string; usd: number; text: string; gives: string[] }
export const premium = CARS.filter((c) => c.usd);
export const ITEMS: Item[] = [
  { id: "aurora", name: "Aurora paint", usd: 1, text: "A finish that changes colour as you walk around the car. Works on every car.", gives: ["aurora"] },
  ...premium.map((c) => ({ id: c.id, name: c.name, usd: c.usd, text: c.blurb, gives: [c.id] })),
  { id: "all", name: "Everything pack", usd: 15, text: "All six premium cars and the Aurora paint together.", gives: ["aurora", ...premium.map((c) => c.id)] },
];
export interface Shop { name: string; buy(i: Item): Promise<boolean>; restore(): Promise<string[]> }
export let shop: Shop | null = null;
export const setShop = (s: Shop) => { shop = s; };
export const paid = (id: string) => save.owner || !!save.paid[id];
/** Free cars are bought with coins, premium cars come from the shop. The owner has everything. */
export const owns = (id: string) => save.owner || save.owned.includes(id) || !!save.paid[id];
export const give = (i: Item) => { for (const g of i.gives) save.paid[g] = Date.now(); commit(); };
export const count = () => CARS.filter((c) => owns(c.id)).length;
