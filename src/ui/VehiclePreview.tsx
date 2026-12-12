import { useLayoutEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bounds, OrbitControls } from '@react-three/drei';
import { Box, Pause, Play, Rotate3D, X } from 'lucide-react';
import { VEHICLES, type OwnedVehicle } from '../sim/data';
import { VehicleModel } from '../render/models';
import { VehicleLighting } from '../render/VehicleLighting';
import { VehicleThumb } from './VehicleThumb';

function ModelView({
  vehicle,
  inspect = false,
  working = false,
}: {
  vehicle: OwnedVehicle;
  inspect?: boolean;
  working?: boolean;
}) {
  return (
    <Canvas
      orthographic
      shadows={inspect}
      frameloop={working ? 'always' : 'demand'}
      dpr={[1, inspect ? 2 : 1.5]}
      camera={{ position: [10, 8, 12], zoom: 30 }}
      gl={{ alpha: true, antialias: true }}
    >
      <VehicleLighting shadows={inspect} />
      {inspect && (
        <>
          <OrbitControls
            makeDefault
            enablePan={false}
            minZoom={24}
            maxZoom={540}
            maxPolarAngle={Math.PI / 2 - 0.06}
          />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.013, 0]} receiveShadow>
            <planeGeometry args={[32, 32]} />
            <shadowMaterial transparent opacity={0.26} />
          </mesh>
        </>
      )}
      <Bounds
        key={`${vehicle.id}-${Object.values(vehicle.upgrades).join('-')}`}
        observe={inspect}
        fit
        clip
        margin={inspect ? 0.98 : 1.12}
        maxDuration={0}
      >
        <VehicleModel
          kind={vehicle.kind}
          upgrades={vehicle.upgrades}
          working={working}
          grounded={inspect}
        />
      </Bounds>
    </Canvas>
  );
}

function Inspection({ vehicle, close }: { vehicle: OwnedVehicle; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [working, setWorking] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      className="inspect-vehicle"
      aria-label={VEHICLES[vehicle.kind].name}
      ref={dialog}
      onClose={close}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <header>
        <h3>
          {VEHICLES[vehicle.kind].name} <small>#{vehicle.id}</small>
        </h3>
        <button
          className="icon-button"
          aria-label="Close vehicle view"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
      </header>
      <div className="inspect-stage">
        <ModelView vehicle={vehicle} inspect working={working} />
      </div>
      <footer>
        <span>
          <Rotate3D size={18} /> Drag to rotate · Scroll to zoom
        </span>
        <button onClick={() => setWorking((w) => !w)}>
          {working ? <Pause size={15} /> : <Play size={15} />} {working ? 'Stop tool' : 'Run tool'}
        </button>
      </footer>
    </dialog>
  );
}

export function VehiclePreview({ vehicle }: { vehicle: OwnedVehicle }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="vehicle-profile-art"
        aria-label={`Inspect ${VEHICLES[vehicle.kind].name} in 3D`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {Object.values(vehicle.upgrades).some((tier) => tier > 0) ? (
          <div className="vehicle-preview">
            <ModelView vehicle={vehicle} />
          </div>
        ) : (
          <VehicleThumb kind={vehicle.kind} />
        )}
        <Box className="inspect-icon" size={21} />
      </button>
      {open && <Inspection vehicle={vehicle} close={() => setOpen(false)} />}
    </>
  );
}
