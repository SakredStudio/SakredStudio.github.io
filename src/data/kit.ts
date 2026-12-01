import type { MerchantId } from "../lib/affiliate";

export interface KitLink {
  tag: string;
  merchant?: MerchantId;
  query?: string;
  /** When true, prepends the saved concert's artist name (if any) to `query`. */
  useArtist?: boolean;
  /** Non-affiliate reference URL when `merchant` is not set (e.g. Weverse). */
  directUrl?: string;
  sponsored: boolean;
}

export interface KitItem {
  t: string;
  links?: KitLink[];
}

export interface KitPhase {
  phase: string;
  color: string;
  icon: string;
  items: KitItem[];
}

export const CONCERT_KIT: KitPhase[] = [
  {phase:"30 Days Before",color:"#a78bfa",icon:"📅",items:[
    {t:"Secure your ticket",links:[
      {tag:"SeatGeek",merchant:"seatgeek",query:"kpop concert",useArtist:true,sponsored:true},
      {tag:"Vivid Seats",merchant:"vividseats",query:"kpop concert",useArtist:true,sponsored:true},
    ]},
    {t:"Order official lightstick (2-3 wk shipping from Korea)",links:[
      {tag:"Amazon",merchant:"amazon",query:"official lightstick",useArtist:true,sponsored:true},
      {tag:"YesAsia",merchant:"yesasia",query:"official lightstick",useArtist:true,sponsored:true},
      {tag:"Ktown4u",merchant:"ktown4u",query:"lightstick",useArtist:true,sponsored:true},
      {tag:"Weverse",directUrl:"https://weverse.io",sponsored:false},
    ]},
    {t:"Join official fan club for presale access next time"},
    {t:"Start planning your concert outfit"},
  ]},
  {phase:"14 Days Before",color:"#f97316",icon:"👗",items:[
    {t:"Order outfit pieces",links:[
      {tag:"YesStyle",merchant:"yesstyle",query:"kpop concert outfit",sponsored:true},
    ]},
    {t:"Learn fanchants for top 3 songs"},
    {t:"Download Weverse — artists post updates here"},
    {t:"Check venue bag policy (clear bags usually required)",links:[
      {tag:"Clear stadium bags · Amazon",merchant:"amazon",query:"clear stadium bag concert approved",sponsored:true},
    ]},
  ]},
  {phase:"3 Days Before",color:"#22d3ee",icon:"✅",items:[
    {t:"Practise fanchants one final time"},
    {t:"Screenshot your ticket QR — no signal at venue"},
    {t:"Prepare fan banner or slogan if making one"},
    {t:"Check weather, plan layers"},
  ]},
  {phase:"Day Of Concert",color:"#22c55e",icon:"🎤",items:[
    {t:"Arrive 90 min early for lightstick Bluetooth sync"},
    {t:"Grab fan-made slogans outside venue (usually free!)"},
    {t:"Check Weverse for last-minute artist posts"},
    {t:"Charge phone to 100% — it's your backup lightstick",links:[
      {tag:"Power banks · Amazon",merchant:"amazon",query:"portable phone charger power bank",sponsored:true},
    ]},
  ]},
];
