"use client";

import { useParams } from "next/navigation";

import { ModuleWorkspace } from "@/components/module-workspace";

export default function SectionPage() {
  const { section } = useParams<{ section: string }>();
  return <ModuleWorkspace section={section} />;
}
