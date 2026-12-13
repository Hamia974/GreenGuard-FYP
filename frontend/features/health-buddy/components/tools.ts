import { BellRing, CloudSun, FlaskConical, History, Leaf, MapPinned } from "lucide-react";

import type { ToolName } from "../api";

/** The six tools the Health buddy can call, in the order it usually calls them. */
export const TOOLS: { name: ToolName; icon: typeof Leaf }[] = [
  { name: "list_farms", icon: MapPinned },
  { name: "get_recent_alerts", icon: History },
  { name: "get_weather", icon: CloudSun },
  { name: "get_latest_soil_test", icon: FlaskConical },
  { name: "get_latest_leaf_tests", icon: Leaf },
  { name: "send_alert", icon: BellRing },
];
