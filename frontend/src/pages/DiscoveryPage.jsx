
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, BookOpen, Filter, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { discoveryApi } from "../api/services";
import Alert from "../components/Alert";
import CourseCard from "../components/marketplace/CourseCard";
import Pagination from "../components/Pagination";
import "./DiscoveryPage.css";

const EMPTY_FILTERS = { categories: [], tags: [], instructors: [] };

export default function DiscoveryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [availableFilters, setAvailableFilters] = useState(EMPTY_FILTERS);
  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filtersLoading, setFiltersLoading] = useState(true);
  const [error, setError] = useState("");
  const [keywordInput, setKeywordInput] = useState(searchParams.get("keyword") || "");

  const queryString = searchParams.toString();

  const filters = useMemo(() => {
    const params = new URLSearchParams(queryString);
    return {
      keyword: params.get("keyword") || "",
      category: params.get("category") || "",
      instructor: params.get("instructor") || "",
      priceType: params.get("priceType") || "",
      minPrice: params.get("minPrice") || "",
      maxPrice: params.get("maxPrice") || "",
      tags: params.get("tags") || "",
      sortBy: params.get("sortBy") || "newest",
      page: Math.max(1, Number(params.get("page")) || 1),
      limit: 12,
    };
  }, [queryString]);

  const selectedTags = useMemo(() => filters.tags.split(",").filter(Boolean), [filters.tags]);
  const hasActiveFilters = Boolean(filters.keyword || filters.category || filters.instructor || filters.priceType || filters.minPrice || filters.maxPrice || filters.tags);

  useEffect(() => {
    let active = true;

    async function loadFilters() {
      try {
        const response = await discoveryApi.filters();
        if (active) setAvailableFilters(response.data || EMPTY_FILTERS);
      } catch (err) {
        if (active) setError(getErrorMessage(err, "Không thể tải bộ lọc."));
      } finally {
        if (active) setFiltersLoading(false);
      }
    }

    loadFilters();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadCourses() {
      try {
        const response = await discoveryApi.list(filters);
        if (!active) return;
        setCourses(Array.isArray(response.data) ? response.data : []);
        setPagination(response.pagination || null);
        setError("");
      } catch (err) {
        if (!active) return;
        setCourses([]);
        setError(getErrorMessage(err, "Không thể tải danh sách khóa học."));
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCourses();
    return () => { active = false; };
  }, [filters]);

  const updateQuery = (updates) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === "" || value === null || value === undefined) next.delete(key);
      else next.set(key, String(value));
    });
    setSearchParams(next);
  };

  const handleSearch = (event) => {
    event.preventDefault();
    updateQuery({ keyword: keywordInput.trim(), page: 1 });
  };

  const toggleTag = (tagId) => {
    const next = selectedTags.includes(tagId)
      ? selectedTags.filter((id) => id !== tagId)
      : [...selectedTags, tagId];
    updateQuery({ tags: next.join(","), page: 1 });
  };

  const clearFilters = () => {
    setKeywordInput("");
    setSearchParams({});
  };

  return (
    <div className="discovery-page">
      <section className="discovery-heading">
        <div className="discovery-heading-copy">
          <span className="discovery-eyebrow"><BookOpen size={15} /> HỌC TẬP CÙNG CGNDEMY</span>
          <h1>Khám phá khóa học phù hợp với bạn</h1>
          <p>Tìm kiếm kiến thức mới, học cùng giảng viên và phát triển kỹ năng mỗi ngày.</p>
          <Link to="/my-learning" className="discovery-home-link">
            Khóa học của tôi <ArrowRight size={16} />
          </Link>
        </div>
        <div className="discovery-heading-art" aria-hidden="true">
          <div className="discovery-art-ring"><BookOpen size={65} strokeWidth={1.45} /></div>
          <span className="discovery-art-dot dot-one" />
          <span className="discovery-art-dot dot-two" />
        </div>
      </section>

      <form className="discovery-search" onSubmit={handleSearch}>
        <Search size={21} />
        <input
          value={keywordInput}
          onChange={(event) => setKeywordInput(event.target.value)}
          placeholder="Bạn muốn học gì hôm nay?"
          aria-label="Tìm kiếm khóa học"
        />
        <button type="submit">Tìm khóa học <ArrowRight size={17} /></button>
      </form>

      <div className="discovery-layout">
        <aside className="discovery-sidebar">
          <div className="discovery-filter-heading">
            <strong><SlidersHorizontal size={19} /> Bộ lọc</strong>
            <button type="button" onClick={clearFilters} disabled={!hasActiveFilters}>Đặt lại</button>
          </div>

          <label className="discovery-field">
            <span>Danh mục khóa học</span>
            <select value={filters.category} onChange={(event) => updateQuery({ category: event.target.value, page: 1 })}>
              <option value="">Tất cả danh mục</option>
              {availableFilters.categories.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
            </select>
          </label>

          <label className="discovery-field">
            <span>Giảng viên</span>
            <select value={filters.instructor} onChange={(event) => updateQuery({ instructor: event.target.value, page: 1 })}>
              <option value="">Tất cả giảng viên</option>
              {availableFilters.instructors.map((item) => <option key={item._id} value={item._id}>{item.fullName}</option>)}
            </select>
          </label>

          <div className="discovery-field">
            <span>Học phí</span>
            <div className="discovery-radio-list">
              {[
                { value: "", label: "Tất cả mức giá" },
                { value: "free", label: "Miễn phí" },
                { value: "paid", label: "Có phí" },
              ].map((item) => (
                <label key={item.value}>
                  <input type="radio" name="priceType" checked={filters.priceType === item.value} onChange={() => updateQuery({ priceType: item.value, page: 1 })} />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="discovery-field">
            <span>Khoảng giá (VNĐ)</span>
            <div className="discovery-price-range">
              <input type="number" min="0" value={filters.minPrice} onChange={(event) => updateQuery({ minPrice: event.target.value, page: 1 })} placeholder="Từ" aria-label="Giá thấp nhất" />
              <input type="number" min="0" value={filters.maxPrice} onChange={(event) => updateQuery({ maxPrice: event.target.value, page: 1 })} placeholder="Đến" aria-label="Giá cao nhất" />
            </div>
          </div>

          <div className="discovery-field">
            <span>Chủ đề</span>
            {filtersLoading ? (
              <small className="discovery-muted">Đang tải chủ đề...</small>
            ) : availableFilters.tags.length ? (
              <div className="discovery-tag-list">
                {availableFilters.tags.map((tag) => (
                  <label key={tag._id}>
                    <input type="checkbox" checked={selectedTags.includes(tag._id)} onChange={() => toggleTag(tag._id)} />
                    <span>{tag.name}</span>
                  </label>
                ))}
              </div>
            ) : <small className="discovery-muted">Chưa có chủ đề.</small>}
          </div>
        </aside>

        <section className="discovery-results">
          <div className="discovery-results-toolbar">
            <div className="discovery-results-count">
              <span className="discovery-results-icon"><Filter size={19} /></span>
              <div>
                <strong>Danh sách khóa học</strong>
                <small>{pagination?.total ?? courses.length} khóa học phù hợp</small>
              </div>
            </div>

            <label className="discovery-sort">
              <span>Sắp xếp</span>
              <select value={filters.sortBy} onChange={(event) => updateQuery({ sortBy: event.target.value, page: 1 })}>
                <option value="newest">Mới nhất</option>
                <option value="oldest">Cũ nhất</option>
                <option value="price_asc">Giá thấp đến cao</option>
                <option value="price_desc">Giá cao đến thấp</option>
                <option value="title_asc">Tên A – Z</option>
              </select>
            </label>
          </div>

          <Alert>{error}</Alert>

          {loading && courses.length === 0 ? (
            <div className="market-course-grid">
              {Array.from({ length: 6 }).map((_, index) => (
                <div className="market-skeleton" key={index}><i /><span /><span /><b /></div>
              ))}
            </div>
          ) : courses.length > 0 ? (
            <>
              <div className="market-course-grid">
                {courses.map((course) => <CourseCard key={course._id} course={course} />)}
              </div>
              <Pagination pagination={pagination} onChange={(page) => updateQuery({ page })} />
            </>
          ) : !error ? (
            <div className="discovery-empty">
              <Search size={35} />
              <strong>Chưa tìm thấy khóa học phù hợp</strong>
              <p>Hãy thử từ khóa hoặc bộ lọc khác để tìm khóa học bạn muốn.</p>
              <button type="button" onClick={clearFilters}><RotateCcw size={16} /> Xóa bộ lọc</button>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
