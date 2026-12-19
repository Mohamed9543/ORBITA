"use client";
import * as THREE from "three";
import type { BodyId } from "@/lib/bodies";

/** Live display positions (scene units), written by each planet every frame, read by the camera rig and labels. */
export const scenePositions = new Map<BodyId, THREE.Vector3>([["sun", new THREE.Vector3()]]);

/** Whether a body is drawn (false when no ephemeris covers the current date). */
export const sceneVisible = new Map<BodyId, boolean>([["sun", true]]);

/** Label DOM nodes, positioned every frame by the projector inside the canvas (no React re-render). */
export const labelNodes = new Map<BodyId, HTMLElement>();

/** Imperative camera commands for the DOM controls (zoom buttons). Set by the camera rig. */
export const sceneApi: { zoom: (factor: number) => void } = { zoom: () => {} };

/** Free area of the canvas not covered by panels, in CSS pixels from each edge. */
export type Insets = { top: number; right: number; bottom: number; left: number };
