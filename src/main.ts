import { IFCViewer } from "./IFCViewer";

const viewer = new IFCViewer("viewer-container");

await viewer.init();
await viewer.loadIfc("/zerzer.ifc");

setTimeout(async () => {
  await viewer.forceDoubleSideAll();
}, 1000);
