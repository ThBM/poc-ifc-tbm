import * as THREE from "three";
import * as FRAGS from "@thatopen/fragments";
import * as OBC from "@thatopen/components";

export class IFCViewer {
  containerId: string;
  _components = new OBC.Components();
  _world: OBC.SimpleWorld<
    OBC.SimpleScene,
    OBC.SimpleCamera,
    OBC.SimpleRenderer
  > | null = null;
  _currentModel: FRAGS.FragmentsModel | null = null;
  _fragments: OBC.FragmentsManager | null = null;
  _ifcLoader: OBC.IfcLoader | null = null;

  constructor(containerId: string) {
    this.containerId = containerId;
  }

  async init() {
    await this._initWorld(this.containerId);
    await this._initFragments();
    await this._initIfcLoader();
  }

  async _initWorld(containerId: string) {
    const container = document.getElementById(containerId)!;

    const worlds = this._components.get(OBC.Worlds);
    const world = worlds.create<
      OBC.SimpleScene,
      OBC.SimpleCamera,
      OBC.SimpleRenderer
    >();

    this._world = world;

    this._world.scene = new OBC.SimpleScene(this._components);
    this._world.renderer = new OBC.SimpleRenderer(this._components, container);
    this._world.camera = new OBC.SimpleCamera(this._components);

    this._world.scene.setup();
    this._world.scene.three.background = null;

    this._components.init();

    this._components.get(OBC.Grids).create(world);
  }

  async _initFragments() {
    const githubUrl =
      "https://thatopen.github.io/engine_fragment/resources/worker.mjs";
    const fetchedUrl = await fetch(githubUrl);
    const workerBlob = await fetchedUrl.blob();
    const workerFile = new File([workerBlob], "worker.mjs", {
      type: "text/javascript",
    });
    const workerUrl = URL.createObjectURL(workerFile);
    const fragments = this._components.get(OBC.FragmentsManager);
    fragments.init(workerUrl);

    if (!this._world) throw new Error("World not initialized");

    this._world.camera.controls.addEventListener("rest", () =>
      fragments.core.update(true)
    );

    // Ensures that once the Fragments model is loaded
    // (converted from the IFC in this case),
    // it utilizes the world camera for updates
    // and is added to the scene.
    fragments.list.onItemSet.add(({ value: model }) => {
      this._currentModel = model;

      if (!this._world) throw new Error("World not initialized");

      model.useCamera(this._world.camera.three);
      this._world.scene.three.add(model.object);
      fragments.core.update(true);
    });

    this._fragments = fragments;
  }

  async _initIfcLoader() {
    this._ifcLoader = this._components.get(OBC.IfcLoader);

    await this._ifcLoader.setup({
      autoSetWasm: false,
      wasm: {
        path: "https://unpkg.com/web-ifc@0.0.71/",
        absolute: true,
      },
    });
  }

  async loadIfc(path: string) {
    if (!this._ifcLoader) throw new Error("IFC Loader not initialized");

    const file = await fetch(path);
    const data = await file.arrayBuffer();
    const buffer = new Uint8Array(data);
    await this._ifcLoader.load(buffer, false, path);
  }

  async forceDoubleSideAll() {
    if (!this._currentModel) {
      throw new Error("No model loaded");
    }

    if (!this._fragments) {
      throw new Error("Fragments Manager not initialized");
    }

    if (!this._world) {
      throw new Error("World not initialized");
    }

    try {
      let materialsModified = 0;
      let objectsProcessed = 0;

      // Parcourir TOUS les objets sans exception
      this._currentModel.object.traverse((child: any) => {
        objectsProcessed++;

        if (child.material) {
          // Traiter les tableaux de matériaux
          if (Array.isArray(child.material)) {
            child.material.forEach((mat: any) => {
              if (mat.side !== THREE.DoubleSide) {
                console.log(mat);
                mat.side = THREE.DoubleSide;
                mat.needsUpdate = true;
                materialsModified++;
              }
            });
          } else {
            // Matériau unique
            if (child.material.side !== THREE.DoubleSide) {
              child.material.side = THREE.DoubleSide;
              child.material.needsUpdate = true;
              materialsModified++;
            }
          }

          // S'assurer que l'objet est visible
          child.visible = true;
        }
      });

      // Forcer la mise à jour du rendu
      await this._fragments?.core.update(true);
      if (this._world.renderer) {
        this._world.renderer.three.render(
          this._world.scene.three,
          this._world.camera.three
        );
      }

      console.log(`⚡ OPERATION TERMINÉE:`);
      console.log(`  - ${objectsProcessed} objets traités`);
      console.log(
        `  - ${materialsModified} matériaux modifiés vers DoubleSide`
      );
      console.log(`  🏠 TOUS LES TOITS DEVRAIENT MAINTENANT ÊTRE VISIBLES! 🏠`);
    } catch (error) {
      console.error("Erreur lors du forçage DoubleSide:", error);
    }
  }
}
