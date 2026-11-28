"use client";

import React from "react";
import { Monitor, Server, Network, Phone, Mouse, Box } from "lucide-react";

export function CategoryIcon({ category }: { category: string }) {
  switch (category) {
    case "COMPUTADORA":
      return <Monitor className="size-4 text-muted-foreground" />;
    case "SERVIDOR":
      return <Server className="size-4 text-muted-foreground" />;
    case "RED":
      return <Network className="size-4 text-muted-foreground" />;
    case "TELEFONIA_IP":
      return <Phone className="size-4 text-muted-foreground" />;
    case "PERIFERICO":
      return <Mouse className="size-4 text-muted-foreground" />;
    default:
      return <Box className="size-4 text-muted-foreground" />;
  }
}
