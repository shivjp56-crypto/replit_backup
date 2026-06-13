import { useState } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, Droplet, Fuel, Coins } from "lucide-react";
import { useGetDailySummary, useGetWeeklySummary } from "@workspace/api-client-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export default function Dashboard() {
  const [date, setDate] = useState<Date>(new Date());
  const dateStr = format(date, "yyyy-MM-dd");

  const { data: dailySummary, isLoading: isDailyLoading } = useGetDailySummary({ date: dateStr }, {
    query: { enabled: !!dateStr, queryKey: ['/api/daily-summary', { date: dateStr }] }
  });

  const { data: weeklySummary, isLoading: isWeeklyLoading } = useGetWeeklySummary({
    query: { queryKey: ['/api/weekly-summary'] }
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-slate-500">Sales and consumption overview</p>
        </div>
        
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant={"outline"}
              className={cn(
                "w-[240px] justify-start text-left font-normal bg-white",
                !date && "text-muted-foreground"
              )}
              data-testid="button-date-picker"
            >
              <CalendarIcon className="mr-2 h-4 w-4" />
              {date ? format(date, "PPP") : <span>Pick a date</span>}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="end">
            <Calendar
              mode="single"
              selected={date}
              onSelect={(d) => d && setDate(d)}
              initialFocus
            />
          </PopoverContent>
        </Popover>
      </div>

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
              <div className="text-2xl font-bold font-mono" data-testid="text-total-revenue">
                ₹{dailySummary?.totalRevenue?.toFixed(2) || "0.00"}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-secondary shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Petrol Sold</CardTitle>
            <Fuel className="h-4 w-4 text-secondary" />
          </CardHeader>
          <CardContent>
            {isDailyLoading ? (
              <Skeleton className="h-8 w-[100px]" />
            ) : (
              <div className="text-2xl font-bold font-mono" data-testid="text-total-petrol">
                {dailySummary?.totalPetrolLitres?.toFixed(2) || "0.00"} L
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-slate-700 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Diesel Sold</CardTitle>
            <Droplet className="h-4 w-4 text-slate-700" />
          </CardHeader>
          <CardContent>
            {isDailyLoading ? (
              <Skeleton className="h-8 w-[100px]" />
            ) : (
              <div className="text-2xl font-bold font-mono" data-testid="text-total-diesel">
                {dailySummary?.totalDieselLitres?.toFixed(2) || "0.00"} L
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
                      tickFormatter={(val) => `₹${val}`}
                      dx={-10}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: "hsl(var(--card))", borderRadius: "8px", border: "1px solid hsl(var(--border))" }}
                      labelFormatter={(val) => format(new Date(val), "PP")}
                      formatter={(val: number) => [`₹${val.toFixed(2)}`, "Revenue"]}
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
                {[1,2,3,4,5].map(i => <Skeleton key={i} className="h-10 w-full" />)}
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
                      <div className="font-mono font-medium text-sm">{nozzle.consumption ? nozzle.consumption.toFixed(2) : "0.00"} L</div>
                      <div className="font-mono text-xs text-primary">{nozzle.revenue ? `₹${nozzle.revenue.toFixed(2)}` : "₹0.00"}</div>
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
