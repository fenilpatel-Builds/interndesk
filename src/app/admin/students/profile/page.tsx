"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AdminTopbar } from "@/components/admin/topbar";
import { Student360View } from "@/components/admin/student-360-view";
import { Loader2 } from "lucide-react";

function StudentProfileContent() {
  const searchParams = useSearchParams();
  const email = searchParams.get("email") || "";
  const id = searchParams.get("id") || "";
  const name = searchParams.get("name") || "";

  return <Student360View email={email} id={id} name={name} />;
}

export default function AdminStudentProfilePage() {
  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50">
      <AdminTopbar title="Student Full Profile" />
      <main className="flex-1 overflow-y-auto p-6">
        <Suspense
          fallback={
            <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-[#0F4C81]" />
              <span className="text-xs font-semibold">Loading student profile...</span>
            </div>
          }
        >
          <StudentProfileContent />
        </Suspense>
      </main>
    </div>
  );
}
