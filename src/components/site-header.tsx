"use client";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { OfflineStatusBadge } from "@/components/offline-status-badge";
import { usePathname } from "next/navigation";

export function SiteHeader() {
  const pathname = usePathname();

  const getTitle = () => {
    const segments = pathname.split("/").filter(Boolean);

    // ambil segment terakhir
    const last = segments[segments.length - 1] || "dashboard";

    // ubah jadi Title Case
    return last.charAt(0).toUpperCase() + last.slice(1);
  };
  return (
    <header className="sticky top-0 z-30 flex min-h-(--header-height) shrink-0 items-center gap-2 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:min-h-(--header-height)">
      <div className="flex w-full items-center gap-2 px-3 py-1.5 md:gap-1 md:px-4 md:py-0 lg:gap-2 lg:px-6">
        <SidebarTrigger className="size-10 shrink-0 rounded-lg border bg-muted/50 md:-ml-1 md:size-7 md:border-0 md:bg-transparent [&_svg]:size-5 md:[&_svg]:size-4" />
        <Separator
          orientation="vertical"
          className="mx-1 md:mx-2 data-[orientation=vertical]:h-4"
        />
        <h1 className="truncate text-base font-medium">{getTitle()}</h1>
        <OfflineStatusBadge />
      </div>
    </header>
  );
}
