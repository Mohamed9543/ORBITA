"use client";
import * as THREE from "three";
import type { BodyId } from "@/lib/bodies";

/** Live display positions (scene units), written by each planet every frame, read by the camera rig and labels. */
export const scenePositions = new Map<BodyId, THREE.Vector3>([["sun", new THREE.Vector3()]]);

/** Whether a body is drawn (false when no ephemeris covers the current date). */
export const sceneVisible = new Map<BodyId, boolean>([["sun", true]]);

/** Label DOM nodes, positioned every frame by the projector inside the canvas (no React re-render). */
export const labelNodes = new Map<BodyId, HTMLElement>();
