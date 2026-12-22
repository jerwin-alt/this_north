// src/components/Cake3DPreview.jsx
import React, { useMemo, useRef, Suspense } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

// --- Helper Functions ---
const getIcingPosition = (name) => {
  const n = (name || '').toLowerCase();
  if (n.includes('side')) return 'side';
  return 'top';
};
const getIcingColorFromName = (name) => {
  const n = (name || '').toLowerCase();
  if (n.includes('chocolate')) return '#4E342E';
  if (n.includes('strawberry') || n.includes('pink')) return '#F4A6B8';
  if (n.includes('vanilla') || n.includes('cream')) return '#FFF8E7';
  return '#F2EDE4';
};

const CAKE_TILT_X = 0.75;
const CAKE_ROT_Y = Math.PI / 4;

// Compute camera fit based on the rotated cake bounding sphere.
// Handles 1/2/3 tiers, square vs round, and canvas aspect ratio.
const computeCameraFit = ({
  shape,
  baseRadius,
  totalHeight,
  aspect = 1,
  fovDeg = 75,
  margin = 1.18,
}) => {
  const minY = -0.15; // board bottom
  const maxY = totalHeight + 0.55; // top tier + top decorations (berries/candles)
  const sphereCenterY = (minY + maxY) / 2;
  const halfH = (maxY - minY) / 2;

  const effectiveRadius = shape === 'square' ? baseRadius * Math.SQRT2 : baseRadius;
  const maxR = effectiveRadius + 0.35; // board + piping/decoration offset

  const R = Math.sqrt(halfH * halfH + maxR * maxR);

  // World center after rotation around origin by CAKE_TILT_X
  const worldCenterY = sphereCenterY * Math.cos(CAKE_TILT_X);
  const worldCenterZ = sphereCenterY * Math.sin(CAKE_TILT_X);

  const thetaV = ((fovDeg || 75) * Math.PI) / 180 / 2;
  const thetaH = Math.atan(Math.tan(thetaV) * Math.max(0.1, aspect));
  const sinV = Math.max(0.001, Math.sin(thetaV));
  const sinH = Math.max(0.001, Math.sin(thetaH));

  const dV = (R * margin) / sinV;
  const dH = (R * margin) / sinH;
  const distance = Math.max(dV, dH);

  return { sphereCenterY, worldCenterY, worldCenterZ, distance };
};

// --- PIPING COMPONENT ---
const Piping = ({ shape, radius, yPos }) => {
  const meshRef = useRef();
  const dummy = new THREE.Object3D();

  const positions = useMemo(() => {
    const spacing = 0.12;
    const points = [];
    if (shape === 'round') {
      const circumference = 2 * Math.PI * radius;
      const count = Math.floor(circumference / spacing);
      const angleStep = (Math.PI * 2) / count;
      for (let i = 0; i < count; i++) {
        const angle = i * angleStep;
        points.push([Math.cos(angle) * radius, yPos, Math.sin(angle) * radius]);
      }
    } else {
      const sideLength = radius * 2;
      const countPerSide = Math.floor(sideLength / spacing);
      const actualSpacing = sideLength / countPerSide;
      for (let i = 0; i <= countPerSide; i++) points.push([-radius + i * actualSpacing, yPos, -radius]);
      for (let i = 1; i <= countPerSide; i++) points.push([radius, yPos, -radius + i * actualSpacing]);
      for (let i = 1; i <= countPerSide; i++) points.push([radius - i * actualSpacing, yPos, radius]);
      for (let i = 1; i < countPerSide; i++) points.push([-radius, yPos, radius - i * actualSpacing]);
    }
    return points;
  }, [shape, radius, yPos]);

  React.useLayoutEffect(() => {
    if (meshRef.current && positions.length > 0) {
      positions.forEach((pos, i) => {
        dummy.position.set(pos[0], pos[1], pos[2]);
        dummy.scale.set(1, 1.2, 1);
        dummy.updateMatrix();
        meshRef.current.setMatrixAt(i, dummy.matrix);
      });
      meshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [positions]);

  if (positions.length === 0) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, positions.length]} raycast={() => null}>
      <sphereGeometry args={[0.08, 8, 8]} />
      <meshStandardMaterial color="#FFF8E7" roughness={0.4} />
    </instancedMesh>
  );
};

// --- CUSTOM 3D TEXT BILLBOARD ---
const CustomTextBillboard = ({
  text,
  fontStyle,
  color,
  position,
  rotation,
  scale,
  isTop,
  tierRadius,
  onClick,
  opacity,
}) => {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const fontSize = 72;
    const padding = 24;
    const fontMap = {
      elegant: `italic ${fontSize}px Georgia, serif`,
      serif: `${fontSize}px Georgia, "Times New Roman", serif`,
      sans: `${fontSize}px Arial, Helvetica, sans-serif`,
      bold: `bold ${fontSize}px Arial, Helvetica, sans-serif`,
      rounded: `600 ${fontSize}px "Trebuchet MS", "Segoe UI", sans-serif`,
      handwritten: `italic ${fontSize}px "Comic Sans MS", "Brush Script MT", cursive`,
      decorative: `bold ${fontSize}px "Palatino Linotype", Georgia, serif`,
    };
    const font = fontMap[(fontStyle || 'sans').toLowerCase()] || fontMap.sans;

    ctx.font = font;
    const safeText = String(text || '').slice(0, 30);
    const metrics = ctx.measureText(safeText);
    const width = Math.max(256, Math.ceil(metrics.width) + padding * 2);
    const height = fontSize + padding * 2;

    canvas.width = width;
    canvas.height = height;

    ctx.font = font;
    ctx.fillStyle = color || '#FFF8E7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.lineWidth = Math.max(4, fontSize * 0.08);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.strokeText(safeText, width / 2, height / 2);
    ctx.fillText(safeText, width / 2, height / 2);

    const tex = new THREE.CanvasTexture(canvas);
    if ('SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
    else if ('sRGBEncoding' in THREE) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }, [text, fontStyle, color]);

  if (!texture) return null;

  const aspect = texture.image ? texture.image.width / texture.image.height : 4;
  let h = 0.28 * (scale || 1);
  let w = h * aspect;

  if (tierRadius && tierRadius > 0) {
    const maxW = isTop
      ? tierRadius * 1.6
      : Math.min(tierRadius * 2.2, Math.PI * tierRadius * 0.9);
    if (w > maxW) {
      w = maxW;
      h = w / aspect;
    }
  }

  const materialProps = {
    map: texture,
    transparent: true,
    opacity: opacity ?? 1,
    side: THREE.DoubleSide,
    depthWrite: false,
  };

  if (isTop) {
    const yaw = rotation?.[1] || 0;
    return (
      <group position={position} rotation={[0, yaw, 0]} onClick={onClick}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial {...materialProps} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={position} rotation={rotation} onClick={onClick}>
      <mesh>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial {...materialProps} />
      </mesh>
    </group>
  );
};

// --- 3D DECORATION COMPONENT ---
const Decoration3D = ({ position, rotation, dec, onSelect, selectedDecoration, tierRadius }) => {
  const element = dec?.element || {};
  const name = (
    element.element_name ||
    dec?.element_name ||
    element.element_type ||
    dec?.element_type ||
    ''
  ).toLowerCase().trim();
  const rawType = (element.element_type || dec?.element_type || '').toLowerCase().trim();
  const rawCategory = (element.category || dec?.category || '').toLowerCase().trim();
  const scale = dec.scale ?? 1;

  const isDimmed = selectedDecoration != null && selectedDecoration !== dec;
  const opacity = isDimmed ? 0.25 : 1;
  const transparent = isDimmed;

  const handleClick = (e) => {
    e.stopPropagation();
    if (onSelect) onSelect(dec);
  };

  // 0. ICING / FROSTING
  if (
    rawType === 'icing' ||
    name.includes('frosting') ||
    name.includes('icing') ||
    rawCategory.includes('frosting')
  ) {
    return null;
  }

  // 0b. CUSTOM 3D TEXT
  const customTextMeta =
    dec?.colors?.__customText ||
    dec?.customText ||
    dec?.custom_text ||
    element?.custom_text;

  if (customTextMeta || rawType === 'custom_text') {
    const text =
      typeof customTextMeta === 'string'
        ? customTextMeta
        : customTextMeta?.text || dec?.element_name || '';
    if (!text) return null;

    const fontStyle = customTextMeta?.fontStyle || dec?.fontStyle || 'sans';
    const textColor = customTextMeta?.color || dec?.textColor || dec?.color || '#FFF8E7';
    const isTop = resolveIsTopPlacement(dec);

    return (
      <CustomTextBillboard
        text={text}
        fontStyle={fontStyle}
        color={textColor}
        position={position}
        rotation={rotation}
        scale={scale}
        isTop={isTop}
        tierRadius={tierRadius}
        onClick={handleClick}
        opacity={opacity}
      />
    );
  }

  const customColor = dec?.color || element?.color || null;

  // 1. STRAWBERRY
  if (name.includes('strawberry')) {
    const strawberryPoints = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const y = -0.25 + t * 0.45;
      let radius = 0;
      if (t < 0.7) radius = Math.sin((t / 0.7) * (Math.PI / 2)) * 0.14;
      else radius = Math.cos(((t - 0.7) / 0.3) * (Math.PI / 2)) * 0.14;
      if (t === 0 || t === 1) radius = 0;
      strawberryPoints.push(new THREE.Vector2(radius, y));
    }
    return (
      <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
        <mesh castShadow>
          <latheGeometry args={[strawberryPoints, 32]} />
          <meshStandardMaterial
            color={customColor || '#D90429'}
            roughness={0.4}
            side={THREE.DoubleSide}
            transparent={transparent}
            opacity={opacity}
          />
        </mesh>
        {Array.from({ length: 15 }).map((_, i) => {
          const angle = (i / 15) * Math.PI * 2;
          const yPos = -0.15 + (i % 4) * 0.08;
          const radiusAtHeight = Math.sin(((yPos + 0.25) / 0.45) * Math.PI) * 0.14;
          return (
            <mesh
              key={i}
              position={[
                Math.cos(angle) * (radiusAtHeight + 0.01),
                yPos,
                Math.sin(angle) * (radiusAtHeight + 0.01),
              ]}
            >
              <sphereGeometry args={[0.012, 8, 8]} />
              <meshStandardMaterial color="#FFD700" roughness={0.5} transparent={transparent} opacity={opacity} />
            </mesh>
          );
        })}
        {Array.from({ length: 6 }).map((_, i) => {
          const angle = (i / 6) * Math.PI * 2;
          return (
            <mesh
              key={`leaf-${i}`}
              position={[Math.cos(angle) * 0.05, 0.2, Math.sin(angle) * 0.05]}
              rotation={[0.4, angle, 0]}
              castShadow
            >
              <coneGeometry args={[0.04, 0.1, 4]} />
              <meshStandardMaterial color="#2A9D8F" roughness={0.6} transparent={transparent} opacity={opacity} />
            </mesh>
          );
        })}
      </group>
    );
  }

  // 2. CHERRY
  if (name.includes('cherry')) {
    return (
      <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
        <mesh castShadow scale={[1, 0.9, 1]}>
          <sphereGeometry args={[0.12, 16, 16]} />
          <meshStandardMaterial color={customColor || '#9B111E'} roughness={0.15} transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh position={[0.04, 0.04, 0.04]}>
          <sphereGeometry args={[0.04, 8, 8]} />
          <meshStandardMaterial color="#FFCCCC" transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh position={[0.05, 0.15, 0]} rotation={[0, 0, -0.3]}>
          <cylinderGeometry args={[0.008, 0.008, 0.18, 8]} />
          <meshStandardMaterial color="#6B8E23" roughness={0.8} transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh position={[0.1, 0.22, 0]} rotation={[0, 0, 0.5]}>
          <sphereGeometry args={[0.02, 8, 8]} scale={[1, 0.2, 0.5]} />
          <meshStandardMaterial color="#6B8E23" roughness={0.8} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>
    );
  }

  // 3. BLUEBERRY
  if (name.includes('blueberry')) {
    return (
      <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
        <mesh castShadow>
          <sphereGeometry args={[0.1, 16, 16]} />
          <meshStandardMaterial color={customColor || '#2E4053'} roughness={0.5} transparent={transparent} opacity={opacity} />
        </mesh>
        {Array.from({ length: 5 }).map((_, i) => {
          const angle = (i / 5) * Math.PI * 2;
          return (
            <mesh key={`crown-${i}`} position={[Math.cos(angle) * 0.04, 0.08, Math.sin(angle) * 0.04]}>
              <sphereGeometry args={[0.025, 6, 6]} />
              <meshStandardMaterial color="#1B263B" roughness={0.7} transparent={transparent} opacity={opacity} />
            </mesh>
          );
        })}
      </group>
    );
  }

  // 4. FLOWER
  if (name.includes('flower')) {
    return (
      <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
        <mesh castShadow>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshStandardMaterial color="#FFD700" roughness={0.4} transparent={transparent} opacity={opacity} />
        </mesh>
        {Array.from({ length: 5 }).map((_, i) => {
          const angle = (i / 5) * Math.PI * 2;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * 0.08, 0, Math.sin(angle) * 0.08]}
              rotation={[Math.PI / 2, 0, angle]}
              castShadow
            >
              <sphereGeometry args={[0.06, 16, 16]} />
              <meshStandardMaterial color={customColor || '#F5E1E8'} roughness={0.6} transparent={transparent} opacity={opacity} />
            </mesh>
          );
        })}
      </group>
    );
  }

  // 5. SPRINKLES
  if (name.includes('sprinkle')) {
    return (
      <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
        <mesh castShadow>
          <boxGeometry args={[0.02, 0.08, 0.02]} />
          <meshStandardMaterial color={customColor || '#FF4500'} roughness={0.5} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>
    );
  }

  // 6. CANDLE
  if (name.includes('candle')) {
    return (
      <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
        <mesh castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.25, 16]} />
          <meshStandardMaterial color={customColor || '#4169E1'} roughness={0.4} transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh position={[0, 0.16, 0]}>
          <coneGeometry args={[0.02, 0.06, 16]} />
          <meshStandardMaterial color="#FFD700" emissive="#FFA500" emissiveIntensity={0.5} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>
    );
  }

  // 7. CHOCOLATE
  if (name.includes('chocolate') || name.includes('drip')) {
    return (
      <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
        <mesh castShadow>
          <boxGeometry args={[0.12, 0.08, 0.12]} />
          <meshStandardMaterial color={customColor || '#4E342E'} roughness={0.3} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>
    );
  }

  // 8. MACARON
  if (name.includes('macaron')) {
    return (
      <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
        <mesh position={[0, 0.03, 0]} castShadow>
          <sphereGeometry args={[0.1, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={customColor || '#F4A6B8'} roughness={0.6} transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh position={[0, -0.03, 0]} rotation={[Math.PI, 0, 0]} castShadow>
          <sphereGeometry args={[0.1, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={customColor || '#F4A6B8'} roughness={0.6} transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh castShadow>
          <cylinderGeometry args={[0.08, 0.08, 0.02, 16]} />
          <meshStandardMaterial color="#FFF8E7" roughness={0.4} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>
    );
  }

  // 9. FONDANT / MODELING
  if (name.includes('fondant') || rawCategory.includes('modeling')) {
    if (name.includes('leaf')) {
      return (
        <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
          <mesh castShadow>
            <sphereGeometry args={[0.08, 16, 16]} />
            <meshStandardMaterial color={customColor || '#8CBF7A'} roughness={0.5} transparent={transparent} opacity={opacity} />
          </mesh>
        </group>
      );
    }
    return (
      <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
        <mesh castShadow>
          <sphereGeometry args={[0.06, 16, 16]} />
          <meshStandardMaterial color={customColor || '#F5E1E8'} roughness={0.5} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>
    );
  }

  // 10. SUGAR PEARLS / PEARL
  if (name.includes('pearl') || name.includes('sugar')) {
    return (
      <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
        <mesh castShadow>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshStandardMaterial color={customColor || '#FFFFFF'} metalness={0.1} roughness={0.1} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>
    );
  }

  // 11. DEFAULT FALLBACK
  return (
    <group position={position} rotation={rotation} scale={[scale, scale, scale]} onClick={handleClick}>
      <mesh castShadow>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshStandardMaterial color={customColor || '#D4A03D'} roughness={0.5} transparent={transparent} opacity={opacity} />
      </mesh>
    </group>
  );
};

// Robustly resolve top placement (including Custom Text metadata)
function resolveIsTopPlacement(dec) {
  if (!dec) return false;
  if (typeof dec.isTopPlacement === 'boolean') return dec.isTopPlacement;
  if (typeof dec.is_top_placement === 'boolean') return dec.is_top_placement;
  if (dec.textPlacement === 'top' || dec.textPlacement === 'side') {
    return dec.textPlacement === 'top';
  }
  const customTextMeta =
    dec.colors?.__customText || dec.customText || dec.custom_text;
  if (customTextMeta && typeof customTextMeta === 'object' && customTextMeta.placement) {
    return customTextMeta.placement === 'top';
  }
  return false;
}

// --- MAIN 3D CAKE COMPONENT ---
const Cake3D = ({
  shape,
  tierCount,
  sizeInches,
  tierFrostings,
  placedDecorations,
  onSelectDecoration,
  selectedDecoration,
}) => {
  const groupRef = useRef();
  const { camera, size } = useThree();

  const baseRadius = sizeInches / 8;
  const tierHeight = 1.2;
  const tierGap = 0.1;
  const totalHeight = tierCount * tierHeight + (tierCount - 1) * tierGap;

  React.useLayoutEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const fit = computeCameraFit({
      shape,
      baseRadius,
      totalHeight,
      aspect,
      fovDeg: camera.fov || 75,
      margin: 1.18,
    });
    camera.position.set(0, fit.worldCenterY, fit.worldCenterZ + fit.distance);
    camera.lookAt(0, fit.worldCenterY, fit.worldCenterZ);
    if (camera.updateProjectionMatrix) camera.updateProjectionMatrix();
  }, [camera, shape, baseRadius, totalHeight, size.width, size.height]);

  const tiers = Array.from({ length: tierCount }).map((_, index) => {
    const tierIndex = index;
    const scaleFactor = 1 - index * 0.25;
    const currentRadius = baseRadius * scaleFactor;
    const yPosition = index * (tierHeight + tierGap) + tierHeight / 2 + 0.05;

    const frosting = tierFrostings[tierIndex] || {};
    const sideColor = frosting.side || '#F2EDE4';
    const topColor = frosting.top;

    const sideMaterial = new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.8 });
    const topMaterial = new THREE.MeshStandardMaterial({
      color: topColor || '#F2EDE4',
      roughness: topColor ? 0.6 : 0.8,
    });
    const bottomMaterial = new THREE.MeshStandardMaterial({ color: '#F2EDE4', roughness: 0.8 });

    const tierDecorations = (placedDecorations || []).filter(
      (d) => (d.tier_index ?? d.tierIndex ?? 0) === tierIndex
    );

    return (
      <group key={index} position={[0, yPosition, 0]}>
        {shape === 'round' ? (
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[currentRadius, currentRadius, tierHeight, 64]} />
            <primitive object={sideMaterial} attach="material-0" />
            <primitive object={topMaterial} attach="material-1" />
            <primitive object={bottomMaterial} attach="material-2" />
          </mesh>
        ) : (
          <group>
            <mesh position={[0, 0, currentRadius]} castShadow receiveShadow>
              <planeGeometry args={[currentRadius * 2, tierHeight]} />
              <meshStandardMaterial color={sideColor} roughness={0.8} />
            </mesh>
            <mesh position={[0, 0, -currentRadius]} rotation={[0, Math.PI, 0]} castShadow receiveShadow>
              <planeGeometry args={[currentRadius * 2, tierHeight]} />
              <meshStandardMaterial color={sideColor} roughness={0.8} />
            </mesh>
            <mesh position={[-currentRadius, 0, 0]} rotation={[0, -Math.PI / 2, 0]} castShadow receiveShadow>
              <planeGeometry args={[currentRadius * 2, tierHeight]} />
              <meshStandardMaterial color={sideColor} roughness={0.8} />
            </mesh>
            <mesh position={[currentRadius, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow>
              <planeGeometry args={[currentRadius * 2, tierHeight]} />
              <meshStandardMaterial color={sideColor} roughness={0.8} />
            </mesh>
            <mesh position={[0, tierHeight / 2, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[currentRadius * 2, currentRadius * 2]} />
              <meshStandardMaterial color={topColor || '#F2EDE4'} roughness={topColor ? 0.6 : 0.8} />
            </mesh>
            <mesh position={[0, -tierHeight / 2, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[currentRadius * 2, currentRadius * 2]} />
              <meshStandardMaterial color="#F2EDE4" roughness={0.8} />
            </mesh>
          </group>
        )}

        <Piping shape={shape} radius={currentRadius} yPos={tierHeight / 2} />
        <Piping shape={shape} radius={currentRadius} yPos={-tierHeight / 2} />

        {tierDecorations.map((dec, i) => {
          let posX, posZ, localY;
          const scale = dec.scale ?? 1;
          const offset = 0.12 * scale;
          const isTopPlacement = resolveIsTopPlacement(dec);

          if (isTopPlacement) {
            posX = (dec.x / 400 - 0.5) * currentRadius * 2;
            posZ = (dec.y / 400 - 0.5) * currentRadius * 2;
            localY = tierHeight / 2 + 0.05;
          } else {
            const angle = (dec.x / 400) * Math.PI * 2;
            const isCustomTextSide =
              dec.element_type === 'custom_text' ||
              dec.element?.element_type === 'custom_text' ||
              !!dec.colors?.__customText ||
              !!dec.customText;
            localY = (dec.y / 400 - 0.5) * tierHeight * (isCustomTextSide ? 0.6 : 1);
            posX = Math.sin(angle) * (currentRadius + offset);
            posZ = Math.cos(angle) * (currentRadius + offset);
          }

          return (
            <Decoration3D
              key={dec.id || `${dec.element_name}-${i}`}
              position={[posX, localY, posZ]}
              rotation={[
                0,
                (isTopPlacement ? 0 : (dec.x / 400) * Math.PI * 2) +
                  ((dec.rotation || 0) * Math.PI) / 180,
                0,
              ]}
              dec={dec}
              onSelect={onSelectDecoration}
              selectedDecoration={selectedDecoration}
              tierRadius={currentRadius}
            />
          );
        })}
      </group>
    );
  });

  return (
    <group ref={groupRef} rotation={[CAKE_TILT_X, CAKE_ROT_Y, 0]}>
      <group position={[0, -0.1, 0]}>
        <mesh receiveShadow castShadow>
          {shape === 'round' ? (
            <cylinderGeometry args={[baseRadius + 0.2, baseRadius + 0.2, 0.06, 64]} />
          ) : (
            <boxGeometry args={[baseRadius * 2 + 0.4, 0.06, baseRadius * 2 + 0.4]} />
          )}
          <meshStandardMaterial color="#DBC1A1" roughness={0.5} />
        </mesh>
      </group>
      <group>{tiers}</group>
    </group>
  );
};

// --- EXPORTED WRAPPER ---
export default function Cake3DPreview({
  designData,
  size = 200,
  interactive = false,
  onSelectDecoration,
  selectedDecoration,
}) {
  const shape = designData?.cake_size?.shape || 'round';
  const sizeInches = designData?.cake_size?.size_inches || 8;
  const tierCount = designData?.tiers || 1;
  const placedDecorations = designData?.decorations_with_elements || [];

  const baseRadius = sizeInches / 8;
  const tierHeight = 1.2;
  const tierGap = 0.1;
  const totalHeight = tierCount * tierHeight + (tierCount - 1) * tierGap;

  const initialFit = useMemo(
    () =>
      computeCameraFit({
        shape,
        baseRadius,
        totalHeight,
        aspect: 1,
        fovDeg: 75,
        margin: 1.18,
      }),
    [shape, baseRadius, totalHeight]
  );

  const initialCameraPosition = useMemo(
    () => [0, initialFit.worldCenterY, initialFit.worldCenterZ + initialFit.distance],
    [initialFit]
  );

  const orbitTarget = useMemo(
    () => [0, initialFit.worldCenterY, initialFit.worldCenterZ],
    [initialFit]
  );

  const tierFrostings = useMemo(() => {
    const map = {};
    placedDecorations.forEach((dec) => {
      const type = (dec.element_type || dec.element?.element_type || '').toLowerCase();
      if (type !== 'icing') return;
      const tierIdx = dec.tier_index ?? dec.tierIndex ?? 0;
      const pos = getIcingPosition(dec.element_name || dec.element?.element_name || '');
      const color = getIcingColorFromName(dec.element_name || dec.element?.element_name || '');
      if (!map[tierIdx]) map[tierIdx] = {};
      map[tierIdx][pos] = color;
    });
    return map;
  }, [placedDecorations]);

  return (
    <div
      style={{
        width: interactive ? '100%' : size,
        height: interactive ? '100%' : size,
        overflow: 'hidden',
        borderRadius: 8,
        backgroundColor: '#F9F9F9',
        pointerEvents: interactive ? 'auto' : 'none',
      }}
    >
      <Canvas camera={{ position: initialCameraPosition, fov: 75 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[5, 10, 5]} intensity={1.5} castShadow />
        <directionalLight position={[-5, 5, -5]} intensity={0.5} />

        {interactive && (
          <OrbitControls
            enablePan={false}
            enableZoom={true}
            target={orbitTarget}
          />
        )}

        <Suspense fallback={null}>
          <Cake3D
            shape={shape}
            tierCount={tierCount}
            sizeInches={sizeInches}
            tierFrostings={tierFrostings}
            placedDecorations={placedDecorations}
            onSelectDecoration={onSelectDecoration}
            selectedDecoration={selectedDecoration}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}