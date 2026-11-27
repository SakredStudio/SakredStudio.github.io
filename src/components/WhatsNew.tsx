import { useState } from "react";
import { APP_VERSION, WHATS_NEW_LINE, whatsNewAction, readSeen, markSeen } from "../lib/whatsnew";

// One dismissible "what's new" line on Home, once per version, never on a first run (lib/whatsnew.ts).
export function WhatsNew({usedBefore}: {usedBefore: boolean}) {
  const [show, setShow] = useState(() => {
    const action = whatsNewAction(readSeen(), usedBefore);
    if (action === "stamp") markSeen();
    return action === "show";
  });
  if (!show) return null;
  const close = () => { markSeen(); setShow(false); };
  return (
    <div role="note" className="sans" style={{margin:"12px 20px 0",padding:"10px 12px 10px 14px",borderRadius:14,background:"var(--surface)",border:"1px solid var(--border)",display:"flex",gap:10,alignItems:"center",position:"relative",zIndex:2}}>
      <div style={{flex:1,fontSize:13,lineHeight:1.5,color:"var(--t2)"}}><b style={{color:"var(--t1)"}}>Swaiyu {APP_VERSION}.</b> {WHATS_NEW_LINE}</div>
      <button className="tap" onClick={close} aria-label="Dismiss what's new" style={{minWidth:40,minHeight:40,border:"none",background:"none",color:"var(--t2)",fontSize:18,cursor:"pointer"}}>×</button>
    </div>
  );
}
