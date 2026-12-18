import { useEffect, useState } from "react";
import { LayoutDashboard, Users, GraduationCap, BookOpen, Wallet, TrendingUp, BarChart3, PieChart as PieIcon, Trophy, RefreshCw, CalendarDays } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell } from "recharts";
import { dashboardApi } from "../api/services";
import { getErrorMessage } from "../api/client";
import Alert from "../components/Alert";
import "./AdminDashboardPage.css";

const COLORS = {
  published: "#35a77b",
  pending: "#e9af45",
  draft: "#8b7cde",
  rejected: "#e47785",
};

const RANGES = [
  { value: "7days", label: "7 ngày" },
  { value: "30days", label: "30 ngày" },
  { value: "12months", label: "12 tháng" },
];

const formatNumber = (value) => Number(value || 0).toLocaleString("vi-VN");
const formatMoney = (value) => `${formatNumber(value)} ₫`;

const compactMoney = (value) => {
  if (value >= 1e9) return `${Number((value / 1e9).toFixed(1))} tỷ`;
  if (value >= 1e6) return `${Number((value / 1e6).toFixed(1))} tr`;
  if (value >= 1e3) return `${Number((value / 1e3).toFixed(1))}k`;
  return formatNumber(value);
};

const shorten = (value, length = 24) => value.length > length ? `${value.slice(0, length)}…` : value;

function ChartHeader({ icon: Icon, title, description, value, valueLabel }) {
  return (
    <div className="cgn-ad-chart-header">
      <div className="cgn-ad-chart-title">
        <div className="cgn-ad-chart-icon"><Icon size={19} /></div>

        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>

      {value !== undefined && (
        <div className="cgn-ad-chart-value">
          <strong>{value}</strong>
          <small>{valueLabel}</small>
        </div>
      )}
    </div>
  );
}

function EmptyChart({ text = "Chưa có dữ liệu trong khoảng thời gian này." }) {
  return (
    <div className="cgn-ad-empty-chart">
      <BarChart3 size={33} strokeWidth={1.5} />
      <p>{text}</p>
    </div>
  );
}

function RevenueTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  const item = payload[0].payload;

  return (
    <div className="cgn-ad-tooltip">
      <strong>{label}</strong>
      <div><span>Doanh thu</span><b>{formatMoney(item.revenue)}</b></div>
      <div><span>Đơn thanh toán</span><b>{formatNumber(item.orders)}</b></div>
    </div>
  );
}

function EnrollmentTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="cgn-ad-tooltip">
      <strong>{label}</strong>
      <div><span>Lượt đăng ký</span><b>{formatNumber(payload[0].value)}</b></div>
    </div>
  );
}

function CourseTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;

  const item = payload[0].payload;

  return (
    <div className="cgn-ad-tooltip">
      <strong>{item.title}</strong>
      <div><span>Lượt đăng ký</span><b>{formatNumber(item.enrollments)}</b></div>
    </div>
  );
}

export default function AdminDashboardPage() {
  const [range, setRange] = useState("30days");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      setLoading(true);
      setError("");

      try {
        const result = await dashboardApi.admin({ range });

        if (cancelled) return;

        setData(result.data);
      } catch (err) {
        if (cancelled) return;

        setData(null);
        setError(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadDashboard();

    return () => { cancelled = true; };
  }, [range, reloadKey]);

  const overview = data?.overview || {};
  const summary = data?.periodSummary || {};
  const timeline = data?.timeline || [];
  const courseStatuses = data?.courseStatuses || [];
  const topCourses = data?.topCourses || [];

  const pieData = courseStatuses.filter((item) => item.value > 0);
  const courseTotal = overview.courses || 0;

  const metrics = [
    { label: "Học viên", value: formatNumber(overview.students), icon: Users, color: "purple" },
    { label: "Giảng viên", value: formatNumber(overview.instructors), icon: GraduationCap, color: "blue" },
    { label: "Khóa học", value: formatNumber(overview.courses), icon: BookOpen, color: "orange" },
    { label: "Doanh thu tích lũy", value: formatMoney(overview.revenue), icon: Wallet, color: "green" },
  ];

  return (
    <div className="cgn-admin-dashboard">

      {/* HEADER */}
      <header className="cgn-ad-header">
        <div>
          <span className="cgn-ad-eyebrow"><LayoutDashboard size={15} /> QUẢN TRỊ HỆ THỐNG</span>
          <h1>Tổng quan</h1>
          <p>Theo dõi tình hình hoạt động và xu hướng phát triển của CGNdemy.</p>
        </div>

        <div className="cgn-ad-header-icon"><LayoutDashboard size={35} strokeWidth={1.6} /></div>
      </header>

      {/* OVERVIEW */}
      <section className="cgn-ad-metrics">
        {metrics.map(({ label, value, icon: Icon, color }) => (
          <article key={label} className={`cgn-ad-metric ${color}`}>
            <div className="cgn-ad-metric-icon"><Icon size={22} /></div>

            <div>
              <span>{label}</span>
              <strong>{error ? "—" : loading && !data ? "..." : value}</strong>
            </div>
          </article>
        ))}
      </section>

      {/* TIME FILTER */}
      <div className="cgn-ad-analysis-heading">
        <div>
          <h2>Phân tích hoạt động</h2>
          <p>Doanh thu và lượt đăng ký theo thời gian.</p>
        </div>

        <div className="cgn-ad-analysis-tools">
          <div className="cgn-ad-range">
            <CalendarDays size={16} />

            {RANGES.map((item) => (
              <button key={item.value} type="button" className={range === item.value ? "active" : ""} aria-pressed={range === item.value} onClick={() => setRange(item.value)}>
                {item.label}
              </button>
            ))}
          </div>

          <button type="button" className="cgn-ad-refresh" title="Làm mới dữ liệu" aria-label="Làm mới dữ liệu" disabled={loading} onClick={() => setReloadKey((value) => value + 1)}>
            <RefreshCw size={17} className={loading ? "cgn-ad-spin" : ""} />
          </button>
        </div>
      </div>

      <Alert>{error}</Alert>

      {loading ? (
        <div className="cgn-ad-chart-grid">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="cgn-ad-skeleton">
              <span /><span /><div />
            </div>
          ))}
        </div>
      ) : error || !data ? (
        <div className="cgn-ad-chart-card">
          <EmptyChart text="Không thể tải dữ liệu thống kê." />
          <button type="button" className="cgn-ad-retry" onClick={() => setReloadKey((value) => value + 1)}>Thử lại</button>
        </div>
      ) : (
        <div className="cgn-ad-chart-grid">

          {/* REVENUE CHART */}
          <section className="cgn-ad-chart-card">
            <ChartHeader icon={TrendingUp} title="Biểu đồ doanh thu" description="Giá trị đơn hàng đã thanh toán" value={formatMoney(summary.revenue)} valueLabel="Trong kỳ" />

            <div className="cgn-ad-chart-area">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={timeline} margin={{ top: 15, right: 12, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="cgnRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7565df" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#7565df" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid stroke="#ebe9f3" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#858198" }} minTickGap={20} dy={8} />
                  <YAxis width={52} tickFormatter={compactMoney} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#858198" }} domain={[0, (max) => Math.max(1000, max)]} />
                  <Tooltip content={<RevenueTooltip />} />
                  <Area type="monotone" dataKey="revenue" stroke="#7565df" strokeWidth={2.5} fill="url(#cgnRevenueGradient)" activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="cgn-ad-chart-footer">
              <span><i style={{ background: "#7565df" }} /> Doanh thu</span>
              <small>{formatNumber(summary.paidOrders)} đơn đã thanh toán trong kỳ</small>
            </div>
          </section>

          {/* ENROLLMENT CHART */}
          <section className="cgn-ad-chart-card">
            <ChartHeader icon={BarChart3} title="Lượt đăng ký học" description="Số lượt đăng ký được ghi nhận" value={formatNumber(summary.enrollments)} valueLabel="Trong kỳ" />

            <div className="cgn-ad-chart-area">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={timeline} margin={{ top: 15, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#ebe9f3" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#858198" }} minTickGap={20} dy={8} />
                  <YAxis width={35} allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#858198" }} domain={[0, (max) => Math.max(1, max)]} />
                  <Tooltip content={<EnrollmentTooltip />} cursor={{ fill: "#f2f0fa" }} />
                  <Bar dataKey="enrollments" fill="#35a77b" radius={[5, 5, 0, 0]} maxBarSize={30} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="cgn-ad-chart-footer">
              <span><i style={{ background: "#35a77b" }} /> Lượt đăng ký</span>
              <small>Thống kê theo ngày hoặc tháng</small>
            </div>
          </section>

          {/* COURSE STATUS PIE CHART */}
          <section className="cgn-ad-chart-card">
            <ChartHeader icon={PieIcon} title="Trạng thái khóa học" description="Phân bố toàn bộ khóa học hiện tại" />

            {pieData.length === 0 ? (
              <EmptyChart text="Hệ thống chưa có khóa học." />
            ) : (
              <div className="cgn-ad-pie-layout">
                <div className="cgn-ad-pie-area">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius="60%" outerRadius="85%" paddingAngle={pieData.length > 1 ? 3 : 0} stroke="none">
                        {pieData.map((item) => <Cell key={item.status} fill={COLORS[item.status]} />)}
                      </Pie>

                      <Tooltip formatter={(value, name) => [`${formatNumber(value)} khóa học`, name]} />
                    </PieChart>
                  </ResponsiveContainer>

                  <div className="cgn-ad-pie-center">
                    <strong>{formatNumber(courseTotal)}</strong>
                    <small>Khóa học</small>
                  </div>
                </div>

                <div className="cgn-ad-pie-legend">
                  {courseStatuses.map((item) => (
                    <div key={item.status}>
                      <i style={{ background: COLORS[item.status] }} />

                      <span>{item.name}</span>

                      <div>
                        <strong>{formatNumber(item.value)}</strong>
                        <small>{courseTotal ? (item.value / courseTotal * 100).toFixed(1) : 0}%</small>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="cgn-ad-chart-footer">
              <small>Phản ánh trạng thái hiện tại, không phụ thuộc bộ lọc thời gian.</small>
            </div>
          </section>

          {/* TOP COURSES CHART */}
          <section className="cgn-ad-chart-card">
            <ChartHeader icon={Trophy} title="Top 5 khóa học" description="Xếp hạng theo lượt đăng ký trong kỳ" />

            {topCourses.length === 0 ? (
              <EmptyChart text="Chưa có lượt đăng ký để xếp hạng khóa học." />
            ) : (
              <div className="cgn-ad-chart-area">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={topCourses} layout="vertical" margin={{ top: 10, right: 20, left: 0, bottom: 4 }}>
                    <CartesianGrid stroke="#ebe9f3" strokeDasharray="4 4" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#858198" }} />
                    <YAxis type="category" dataKey="title" width={125} tickFormatter={(value) => shorten(value, 20)} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#66627c" }} />
                    <Tooltip content={<CourseTooltip />} cursor={{ fill: "#f2f0fa" }} />

                    <Bar dataKey="enrollments" radius={[0, 5, 5, 0]} maxBarSize={24}>
                      {topCourses.map((item, index) => (
                        <Cell key={item.courseId} fill={["#655bd7", "#8479df", "#9b90e8", "#b0a7ed", "#c6bff4"][index]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="cgn-ad-chart-footer">
              <span><i style={{ background: "#655bd7" }} /> Lượt đăng ký khóa học</span>
            </div>
          </section>
        </div>
      )}

      <footer className="cgn-ad-footer">
        <span><i /> Dữ liệu thống kê từ hệ thống CGNdemy</span>
        <span>Múi giờ: Việt Nam (UTC+7)</span>
      </footer>
    </div>
  );
}