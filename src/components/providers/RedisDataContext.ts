"use client";

import { createContext } from "react";
import type { Body, BodyId } from "@/lib/bodies";
import type { BodyProfile } from "@/lib/profile";
import type { BodyText } from "@/i18n/bodies";
import type { Locale } from "@/i18n/config";

export type RedisData = {
  profiles: BodyProfile[];
  bodiesById: Record<BodyId, Body>;
  text: Record<Locale, Record<BodyId, BodyText>>;
};

export const RedisDataContext = createContext<RedisData | null>(null);
