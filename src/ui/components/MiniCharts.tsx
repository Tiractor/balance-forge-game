import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const TOOLTIP_STYLE = {
  background: "#17222e",
  border: "1px solid #2a3644",
  color: "#e7eef6",
};

export function BarCard({
  title,
  data,
  height = 170,
}: {
  title: string;
  data: Array<{ name: string; value: number }>;
  height?: number;
}) {
  if (data.length === 0) {
    return null;
  }
  return (
    <div className="chart-block">
      <h3>{title}</h3>
      <div className="chart-block__canvas">
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: -8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a3644" />
            <XAxis dataKey="name" tick={{ fill: "#9fb0c3", fontSize: 11 }} />
            <YAxis tick={{ fill: "#9fb0c3", fontSize: 11 }} />
            <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ color: "#e7eef6" }} />
            <Bar dataKey="value" radius={[4, 4, 0, 0]}>
              {data.map((entry, index) => (
                <Cell key={entry.name} fill={index % 2 === 0 ? "#59c3a5" : "#f2b84b"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function LineCard({
  title,
  data,
  lines,
  height = 180,
}: {
  title: string;
  data: Array<Record<string, string | number>>;
  lines: Array<{ key: string; color: string; dashed?: boolean }>;
  height?: number;
}) {
  if (data.length === 0) {
    return null;
  }
  return (
    <div className="chart-block">
      <h3>{title}</h3>
      <div className="chart-block__canvas">
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a3644" />
            <XAxis dataKey="name" tick={{ fill: "#9fb0c3", fontSize: 11 }} />
            <YAxis tick={{ fill: "#9fb0c3", fontSize: 11 }} />
            <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ color: "#e7eef6" }} />
            {lines.map((line) => (
              <Line
                key={line.key}
                type="monotone"
                dataKey={line.key}
                stroke={line.color}
                strokeDasharray={line.dashed ? "4 4" : undefined}
                dot={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
