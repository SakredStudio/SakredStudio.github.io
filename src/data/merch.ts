import type { MerchantId } from "../lib/affiliate";

export interface MerchShop {
  name: string;
  tag: string;
  desc: string;
  color: string;
  price: string;
  url: string;
  merchant?: MerchantId;
  query?: string;
  sponsored: boolean;
}

export const MERCH_SHOPS: MerchShop[] = [
  {name:"Ktown4u",tag:"Pre-Orders",desc:"Pre-orders with POB benefits, group orders, idol birthday events.",color:"#34d399",price:"$15–$60",url:"https://ktown4u.com",merchant:"ktown4u",sponsored:true},
  {name:"YesAsia",tag:"Global Albums",desc:"Albums, DVDs, and official lightsticks with worldwide shipping.",color:"#a78bfa",price:"$16–$85",url:"https://www.yesasia.com",merchant:"yesasia",query:"kpop album",sponsored:true},
  {name:"Amazon K-Pop",tag:"Fast Shipping",desc:"Albums, lightsticks, clear stadium bags & concert essentials with local delivery.",color:"#f97316",price:"$12–$75",url:"https://www.amazon.com",merchant:"amazon",query:"kpop album lightstick",sponsored:true},
  {name:"YesStyle",tag:"Best Value",desc:"K-fashion + K-pop. Often cheaper than Weverse with fast global shipping.",color:"#22d3ee",price:"$12–$80",url:"https://yesstyle.com",merchant:"yesstyle",query:"kpop",sponsored:true},
  {name:"Cokodive",tag:"Budget Pick",desc:"Frequent sales, bundle deals. Great for budget collectors.",color:"#f59e0b",price:"$10–$45",url:"https://cokodive.com",merchant:"cokodive",sponsored:true},
  {name:"Weverse Shop",tag:"Official",desc:"Direct from labels. Albums, lightsticks, official photo books.",color:"#7c3aed",price:"$15–$120",url:"https://weverse.io",sponsored:false},
  {name:"Pocamarket",tag:"Photocards",desc:"Biggest photocard marketplace. Buyer protection, worldwide shipping.",color:"#f43f5e",price:"$2–$50+",url:"https://pocamarket.com",sponsored:true},
];
