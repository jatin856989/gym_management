"use client";
export function Print() { return <div className="mb-4 flex justify-between print:hidden"><button className="btn-quiet" onClick={() => history.back()}>Back</button><button className="btn" onClick={() => print()}>Print or save PDF</button></div>; }
