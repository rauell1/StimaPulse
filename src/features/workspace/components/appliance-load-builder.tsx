"use client";
import { useState } from "react";
import { applianceLoad, type applianceSchema } from "@/domain/appliance-load";
import type { z } from "zod";
export function ApplianceLoadBuilder({ onApply }: { onApply:(profile:ReturnType<typeof applianceLoad>)=>void }) {
  const [items,setItems] = useState<z.infer<typeof applianceSchema>[]>([{name:"Lights",watts:10,count:5,hours:6,startHour:18}]);
  const [error,setError] = useState("");
  return <details className="simple-disclosure"><summary>Estimate use from an equipment list (optional)</summary>
    <p className="field-hint">Use this if you do not have readings or a bill. Include the quantity and hours of use for each item. Motor starting power needs a separate installer check.</p>
    {items.map((item,n)=><div className="appliance-row" key={n}>
      <label className="appliance-name"><span className="field-name">Equipment</span><input value={item.name} maxLength={80} onChange={e=>setItems(old=>old.map((v,k)=>k===n?{...v,name:e.target.value}:v))} /></label>
      {([['watts','Power (watts)',0,1_000_000],['count','Quantity',1,1000],['hours','Hours per day',0,24],['startHour','Start hour (0-23)',0,23]] as const).map(([key,label,min,max])=><label key={key}><span className="field-name">{label}</span><input type="number" value={item[key]} min={min} max={max} step={key==='hours'?0.5:1} onChange={e=>setItems(old=>old.map((v,k)=>k===n?{...v,[key]:e.target.valueAsNumber}:v))} /></label>)}
      {items.length>1 && <button type="button" className="link-button" onClick={()=>setItems(old=>old.filter((_,k)=>k!==n))}>Remove {item.name || "equipment"}</button>}
    </div>)}
    <div className="appliance-actions">
    <button type="button" className="oauth-button" disabled={items.length>=50} onClick={()=>setItems(old=>[...old,{name:"Equipment",watts:100,count:1,hours:1,startHour:9}])}>Add equipment</button>
    <button type="button" className="oauth-button" onClick={()=>{try{onApply(applianceLoad(items));setError("");}catch{setError("Check the equipment quantities, power and hours.");}}}>Use this estimate</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </details>;
}
