import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Timer, TrendingUp, TrendingDown, Mountain, Heart, BarChart3 } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts';

import { recordedSplits, type SplitData } from "@shared/recordedSplits";
import { formatRunDuration } from "@shared/runFormatting";

interface DetailedSplitsAnalysisProps {
  streams?: Parameters<typeof recordedSplits>[1];
  laps?: Parameters<typeof recordedSplits>[0];
  unitPreference?: string;
  loading?: boolean;
}

const SplitsTable = ({ splits, isMetric }: { splits: SplitData[], isMetric: boolean }) => {
  const fastestSplit = splits.reduce((min, split) => split.pace < min.pace ? split : min, splits[0]);
  const slowestSplit = splits.reduce((max, split) => split.pace > max.pace ? split : max, splits[0]);
  
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse" data-testid="splits-table">
          <thead>
            <tr className="border-b bg-gray-50">
              <th className="text-left p-3 font-semibold">Split</th>
              <th className="text-right p-3 font-semibold">Time</th>
              <th className="text-right p-3 font-semibold">Pace</th>
              <th className="text-right p-3 font-semibold">Distance</th>
              {splits.some(s => s.elevation != null) && (
                <th className="text-right p-3 font-semibold">Elevation</th>
              )}
              {splits.some(s => s.avgHeartRate) && (
                <th className="text-right p-3 font-semibold">Avg HR</th>
              )}
              <th className="text-right p-3 font-semibold">vs Avg</th>
            </tr>
          </thead>
          <tbody>
            {splits.map((split, index) => (
              <tr 
                key={index} 
                className={`border-b hover:bg-gray-50 ${
                  fastestSplit.pace !== slowestSplit.pace && split.splitNumber === fastestSplit.splitNumber ? 'bg-green-50' :
                  fastestSplit.pace !== slowestSplit.pace && split.splitNumber === slowestSplit.splitNumber ? 'bg-red-50' : ''
                }`}
                data-testid={`split-row-${split.splitNumber}`}
              >
                <td className="p-3 font-medium">
                  {split.split}
                  {fastestSplit.pace !== slowestSplit.pace && split.splitNumber === fastestSplit.splitNumber && (
                    <Badge variant="secondary" className="ml-2 text-xs bg-green-100 text-green-800">Fastest</Badge>
                  )}
                  {fastestSplit.pace !== slowestSplit.pace && split.splitNumber === slowestSplit.splitNumber && (
                    <Badge variant="secondary" className="ml-2 text-xs bg-red-100 text-red-800">Slowest</Badge>
                  )}
                </td>
                <td className="text-right p-3 font-mono">{split.timeFormatted}</td>
                <td className="text-right p-3 font-mono font-semibold">{split.paceFormatted}</td>
                <td className="text-right p-3">{split.distanceFormatted}</td>
                {splits.some(s => s.elevation != null) && (
                  <td className="text-right p-3">
                    {split.elevation != null ? `+${split.elevation}m` : '-'}
                  </td>
                )}
                {splits.some(s => s.avgHeartRate) && (
                  <td className="text-right p-3">
                    {split.avgHeartRate ? `${split.avgHeartRate} bpm` : '-'}
                  </td>
                )}
                <td className="text-right p-3">
                  <span className={`flex items-center justify-end ${
                    (split.paceVariation || 0) < -2 ? 'text-green-600' : 
                    (split.paceVariation || 0) > 2 ? 'text-red-600' : 'text-gray-600'
                  }`}>
                    {(split.paceVariation || 0) < -2 && <TrendingUp className="w-3 h-3 mr-1" />}
                    {(split.paceVariation || 0) > 2 && <TrendingDown className="w-3 h-3 mr-1" />}
                    {split.paceVariation ? `${split.paceVariation > 0 ? '+' : ''}${split.paceVariation.toFixed(1)}%` : '-'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const SplitsChart = ({ splits }: { splits: SplitData[] }) => {
  const chartData = splits.map(split => ({
    split: split.split,
    pace: split.pace,
    paceFormatted: split.paceFormatted,
    elevation: split.elevation,
    heartRate: split.avgHeartRate,
    paceVariation: split.paceVariation || 0
  }));

  return (
    <div className="space-y-4">
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis 
            dataKey="split" 
            stroke="#6B7280"
            fontSize={12}
            tickLine={false}
            axisLine={false}
          />
          <YAxis 
            domain={['dataMin - 10', 'dataMax + 10']}
            stroke="#6B7280"
            fontSize={12}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value) => {
              const mins = Math.floor(value / 60);
              const secs = Math.round(value % 60);
              return `${mins}:${secs.toString().padStart(2, '0')}`;
            }}
          />
          <Tooltip 
            content={({ active, payload, label }) => {
              if (active && payload && payload.length) {
                const data = payload[0].payload;
                return (
                  <div className="bg-white p-3 border border-gray-200 rounded-lg shadow-lg">
                    <p className="font-semibold text-gray-900">{label}</p>
                    <p className="text-blue-600">Pace: {data.paceFormatted}</p>
                    {data.elevation > 0 && <p className="text-orange-600">Elevation: +{data.elevation}m</p>}
                    {data.heartRate > 0 && <p className="text-red-600">Avg HR: {data.heartRate} bpm</p>}
                    {data.paceVariation !== 0 && (
                      <p className={data.paceVariation > 0 ? 'text-red-600' : 'text-green-600'}>
                        vs Avg: {data.paceVariation > 0 ? '+' : ''}{data.paceVariation.toFixed(1)}%
                      </p>
                    )}
                  </div>
                );
              }
              return null;
            }}
          />
          <Line 
            type="monotone" 
            dataKey="pace" 
            stroke="#3B82F6" 
            strokeWidth={3}
            dot={{ fill: '#3B82F6', strokeWidth: 2, r: 4 }}
            activeDot={{ r: 6, stroke: '#3B82F6', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

const SplitsAnalysis = ({ splits }: { splits: SplitData[] }) => {
  if (splits.length === 0) return null;

  const fastestSplit = splits.reduce((min, split) => split.pace < min.pace ? split : min, splits[0]);
  const slowestSplit = splits.reduce((max, split) => split.pace > max.pace ? split : max, splits[0]);
  if (splits.length < 2) return <p>Two or more recorded splits are needed for comparison.</p>;
  const paceRange = slowestSplit.pace - fastestSplit.pace;
  const consistentSplits = splits.filter(split => Math.abs((split.paceVariation || 0)) < 5).length;
  const consistencyPercentage = (consistentSplits / splits.length) * 100;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card className="p-4">
        <div className="space-y-2">
          <h4 className="font-semibold text-green-900 flex items-center">
            <TrendingUp className="w-4 h-4 mr-2" />
            Fastest Split
          </h4>
          <div className="text-2xl font-bold text-green-600">{fastestSplit.paceFormatted}</div>
          <p className="text-sm text-green-800">Split {fastestSplit.splitNumber} - {fastestSplit.timeFormatted}</p>
        </div>
      </Card>

      <Card className="p-4">
        <div className="space-y-2">
          <h4 className="font-semibold text-red-900 flex items-center">
            <TrendingDown className="w-4 h-4 mr-2" />
            Slowest Split
          </h4>
          <div className="text-2xl font-bold text-red-600">{slowestSplit.paceFormatted}</div>
          <p className="text-sm text-red-800">Split {slowestSplit.splitNumber} - {slowestSplit.timeFormatted}</p>
        </div>
      </Card>

      <Card className="p-4">
        <div className="space-y-2">
          <h4 className="font-semibold text-blue-900 flex items-center">
            <BarChart3 className="w-4 h-4 mr-2" />
            Pace Consistency
          </h4>
          <div className="text-2xl font-bold text-blue-600">{consistencyPercentage.toFixed(0)}%</div>
          <p className="text-sm text-blue-800">{consistentSplits} of {splits.length} splits within 5% of average</p>
        </div>
      </Card>

      <Card className="p-4">
        <div className="space-y-2">
          <h4 className="font-semibold text-purple-900 flex items-center">
            <Timer className="w-4 h-4 mr-2" />
            Pace Range
          </h4>
          <div className="text-2xl font-bold text-purple-600">
            {formatRunDuration(paceRange)}
          </div>
          <p className="text-sm text-purple-800">Difference between fastest and slowest</p>
        </div>
      </Card>
    </div>
  );
};

export default function DetailedSplitsAnalysis({ loading, streams, laps, unitPreference }: DetailedSplitsAnalysisProps) {
  const splits = recordedSplits(laps, streams, unitPreference);
  const isMetric = unitPreference !== 'mi' && unitPreference !== 'miles';


  if (splits.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Timer className="mr-2 h-5 w-5 text-blue-600" />
            Detailed Splits Analysis
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-6">
            <Timer className="mx-auto h-12 w-12 text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">{loading ? "Looking for recorded splits…" : "No recorded splits available"}</h3>
            <p className="text-gray-500 text-sm">{loading ? "Your recorded laps will appear here if available." : "We need lap data or a complete distance and time interval. A run total alone can’t tell us your splits."}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center">
            <Timer className="mr-2 h-5 w-5 text-blue-600" />
            Detailed Splits Analysis
          </div>
          <Badge variant="secondary" className="bg-teal-50 text-teal-900">
            {splits[0].source === "lap" ? "Recorded laps" : "From recorded samples"}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-3 text-sm text-gray-600">{splits[0].source === "lap" ? "Moving time from recorded laps." : "Elapsed time between recorded samples at each full distance interval. Pauses count."} Pace per {isMetric ? "kilometer" : "mile"}.</p>
        <Tabs defaultValue="table" className="space-y-4">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="table" data-testid="tab-splits-table">Table View</TabsTrigger>
            <TabsTrigger value="chart" data-testid="tab-splits-chart">Chart View</TabsTrigger>
            <TabsTrigger value="analysis" data-testid="tab-splits-analysis">Analysis</TabsTrigger>
          </TabsList>
          
          <TabsContent value="table" data-testid="content-splits-table">
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-gray-900">Split-by-Split Breakdown</h3>
              <SplitsTable splits={splits} isMetric={isMetric} />
            </div>
          </TabsContent>

          <TabsContent value="chart" data-testid="content-splits-chart">
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-gray-900">Pace Progression</h3>
              <SplitsChart splits={splits} />
            </div>
          </TabsContent>

          <TabsContent value="analysis" data-testid="content-splits-analysis">
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-gray-900">Performance Analysis</h3>
              <SplitsAnalysis splits={splits} />
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
