import { useState } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, Droplet, Fuel, Coins, TrendingUp, TrendingDown, X, RefreshCw } from "lucide-react";
import { useGetDailySummary, useGetWeeklySummary } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type PriceAlert = {
  id: number;
  fuelType: string;
  oldPrice: number;
  newPrice: number;
  detectedAt: string;
};

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function fetchAlerts(): Promise<PriceAlert[]> {
  const res = await fetch(`${BASE}/api/prices/alerts`);
  if (!res.ok) return [];
  return res.json();
}

async function acceptAlert(id: number): Promise<void> {
  await fetch(`${BASE}/api/prices/alerts/${id}/accept`, { method: "POST" });
}

async function dismissAlert(id: number): Promise<void> {
  await fetch(`${BASE}/api/prices/alerts/${id}/dismiss`, { method: "POST" });
}

async function checkMarket(): Promise<void> {
  await fetch(`${BASE}/api/prices/check-market`, { method: "POST" });
}

function PriceAlertBanner({ alerts, onAccept, onDismiss }: {
  alerts: PriceAlert[];
  onAccept: (id: number) => void;
  onDismiss: (id: number) => void;
}) {
  if (alerts.length === 0) return null;

  return (
    <div className="space-y-2">
      {alerts.map(alert => {
        const isIncrease = alert.newPrice > alert.oldPrice;
        const diff = Math.abs(alert.newPrice - alert.oldPrice).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const fuelLabel = alert.fuelType.charAt(0).toUpperCase() + alert.fuelType.slice(1);

        return (
          <div
            key={alert.id}
            className={cn(
              "rounded-lg border px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3",
              isIncrease
                ? "bg-red-50 border-red-200 text-red-900"
                : "bg-green-50 border-green-200 text-green-900"
            )}
          >
            <div className="flex items-center gap-2 flex-1">
              {isIncrease
                ? <TrendingUp className="h-4 w-4 shrink-0 text-red-600" />
                : <TrendingDown className="h-4 w-4 shrink-0 text-green-600" />}
              <div className="text-sm">
                <span className="font-semibold">{fuelLabel} price update — Karnataka market:</span>{" "}
                <span className="font-mono">₹{alert.oldPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                {" "}&rarr;{" "}
                <span className="font-mono font-bold">₹{alert.newPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                {" "}
                <span className={cn("text-xs font-medium", isIncrease ? "text-red-600" : "text-green-700")}>
                  ({isIncrease ? "+" : "-"}₹{diff}/L)
                </span>
                <span className="text-xs text-muted-foreground ml-2">Detected {format(new Date(alert.detectedAt), "MMM d")}</span>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                className={cn(
                  "h-7 text-xs",
                  isIncrease
                    ? "border-red-300 text-red-800 hover:bg-red-100"
                    : "border-green-300 text-green-800 hover:bg-green-100"
                )}
                onClick={() => onAccept(alert.id)}
              >
                Accept &amp; Update
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={() => onDismiss(alert.id)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Dashboard() {
  const [date, setDate] = useState<Date>(new Date());
  const dateStr = format(date, "yyyy-MM-dd");
  const queryClient = useQueryClient();

  const { data: dailySummary, isLoading: isDailyLoading } = useGetDailySummary({ date: dateStr }, {
    query: { enabled: !!dateStr, queryKey: ["/api/daily-summary", { date: dateStr }] }
  });

  const { data: weeklySummary, isLoading: isWeeklyLoading } = useGetWeeklySummary({
    query: { queryKey: ["/api/weekly-summary"] }
  });

  const { data: alerts = [] } = useQuery({
    queryKey: ["/api/prices/alerts"],
    queryFn: fetchAlerts,
    refetchInterval: 60_000, // re-check every minute
  });

  const acceptMutation = useMutation({
    mutationFn: acceptAlert,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/prices/alerts"] }),
  });

  const dismissMutation = useMutation({
    mutationFn: dismissAlert,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/prices/alerts"] }),
  });

  const checkMutation = useMutation({
    mutationFn: checkMarket,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/prices/alerts"] }),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-slate-500">Sales and consumption overview</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => checkMutation.mutate()}
            disabled={checkMutation.isPending}
            title="Check current Karnataka fuel prices from market"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", checkMutation.isPending && "animate-spin")} />
            Check Prices
          </Button>

          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn("w-[220px] justify-start text-left font-normal bg-white", !date && "text-muted-foreground")}
                data-testid="button-date-picker"
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date ? format(date, "PPP") : <span>Pick a date</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar mode="single" selected={date} onSelect={(d) => d && setDate(d)} initialFocus />
            </PopoverContent>
          </Popover>
        </div>
      </div>
      {/* Price change alerts */}
      <PriceAlertBanner
        alerts={alerts}
        onAccept={(id) => acceptMutation.mutate(id)}
        onDismiss={(id) => dismissMutation.mutate(id)}
      />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-t-4 border-t-primary shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Total Revenue</CardTitle>
            <Coins className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            {isDailyLoading ? (
              <Skeleton className="h-8 w-[120px]" />
            ) : (
              <div className="text-2xl font-bold font-mono text-left" data-testid="text-total-revenue">
                ₹{dailySummary?.totalRevenue?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || "0.00"}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-secondary shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Petrol Consumption</CardTitle>
            <Fuel className="h-4 w-4 text-secondary" />
          </CardHeader>
          <CardContent>
            {isDailyLoading ? (
              <Skeleton className="h-8 w-[100px]" />
            ) : (
              <div className="text-2xl font-bold font-mono" data-testid="text-total-petrol">
                {dailySummary?.totalPetrolLitres?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || "0.00"} L
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-slate-700 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Diesel Consumption</CardTitle>
            <Droplet className="h-4 w-4 text-slate-700" />
          </CardHeader>
          <CardContent>
            {isDailyLoading ? (
              <Skeleton className="h-8 w-[100px]" />
            ) : (
              <div className="text-2xl font-bold font-mono" data-testid="text-total-diesel">
                {dailySummary?.totalDieselLitres?.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || "0.00"} L
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 shadow-sm">
          <CardHeader>
            <CardTitle>7-Day Revenue Trend</CardTitle>
            <CardDescription>Daily revenue performance for the past week</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px] w-full">
              {isWeeklyLoading ? (
                <Skeleton className="h-full w-full" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklySummary || []} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(val) => format(new Date(val), "MMM d")}
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      dy={10}
                    />
                    <YAxis
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val) => val === 0 ? "₹0" : `₹${(Number(val) / 100000).toFixed(Number(val) % 100000 === 0 ? 0 : 1)}L`}
                      dx={-10}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: "hsl(var(--card))", borderRadius: "8px", border: "1px solid hsl(var(--border))" }}
                      labelFormatter={(val) => format(new Date(val), "PP")}
                      formatter={(val: number) => [`₹${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, "Revenue"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalRevenue"
                      stroke="hsl(var(--primary))"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorRevenue)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Nozzle Breakdown</CardTitle>
            <CardDescription>Consumption per nozzle for {format(date, "PP")}</CardDescription>
          </CardHeader>
          <CardContent>
            {isDailyLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-10 w-full" />)}
              </div>
            ) : dailySummary?.nozzles && dailySummary.nozzles.length > 0 ? (
              <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2">
                {dailySummary.nozzles.map((nozzle) => (
                  <div key={`${nozzle.pumpId}-${nozzle.nozzleId}`} className="flex justify-between items-center border-b pb-2 last:border-0 last:pb-0">
                    <div>
                      <div className="font-medium text-sm text-slate-900">{nozzle.nozzleLabel}</div>
                      <div className="text-xs text-slate-500">{nozzle.fuelType.toUpperCase()}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-medium text-sm">{nozzle.consumption ? nozzle.consumption.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"} L</div>
                      <div className="font-mono text-xs text-primary">{nozzle.revenue ? `₹${nozzle.revenue.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "₹0.00"}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-slate-500 text-sm">
                No readings found for this date.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
