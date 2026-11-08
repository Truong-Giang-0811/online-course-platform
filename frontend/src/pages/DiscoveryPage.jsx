import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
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
  const [selectedTags, setSelectedTags] = useState((searchParams.get("tags") || "").split(",").filter(Boolean));

  const filters = useMemo(() => ({
    keyword: searchParams.get("keyword") || "",
    category: searchParams.get("category") || "",
    instructor: searchParams.get("instructor") || "",
    priceType: searchParams.get("priceType") || "",
    minPrice: searchParams.get("minPrice") || "",
    maxPrice: searchParams.get("maxPrice") || "",
    sortBy: searchParams.get("sortBy") || "newest",
    page: Number(searchParams.get("page") || 1),
    limit: 12,
  }), [searchParams]);

  useEffect(() => {
    setKeywordInput(searchParams.get("keyword") || "");
    setSelectedTags((searchParams.get("tags") || "").split(",").filter(Boolean));
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    discoveryApi.filters()
      .then((response) => active && setAvailableFilters(response.data || EMPTY_FILTERS))
      .catch((err) => active && setError(getErrorMessage(err, "Không thể tải bộ lọc.")))
      .finally(() => active && setFiltersLoading(false));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = { ...filters };
    if (selectedTags.length) params.tags = selectedTags.join(",");
    discoveryApi.list(params)
      .then((response) => {
        if (!active) return;
        setCourses(response.data || []);
        setPagination(response.pagination || null);
      })
      .catch((err) => active && setError(getErrorMessage(err, "Không thể tải danh sách khóa học.")))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [filters, selectedTags]);

  const updateQuery = (updates) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === "" || value === null || value === undefined) next.delete(key);
      else next.set(key, String(value));
    });
    setSearchParams(next);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    updateQuery({ keyword: keywordInput.trim(), page: 1 });
  };

  const toggleTag = (tagId) => {
    const next = selectedTags.includes(tagId)
      ? selectedTags.filter((id) => id !== tagId)
      : [...selectedTags, tagId];
    setSelectedTags(next);
    updateQuery({ tags: next.join(","), page: 1 });
  };

  const clearFilters = () => {
    setKeywordInput("");
    setSelectedTags([]);
    setSearchParams({});
  };

  return (
    <div className="discovery-page">
      <section className="discovery-heading">
        <div>
          <span className="discovery-eyebrow">ORBITLEARN MARKETPLACE</span>
          <h1>Khám phá khóa học</h1>
          <p>Tìm chương trình học phù hợp với kỹ năng và mục tiêu của bạn.</p>
        </div>
        <Link to="/" className="discovery-home-link">← Trang chủ</Link>
      </section>

      <form className="discovery-search" onSubmit={submitSearch}>
        <span aria-hidden="true">⌕</span>
        <input value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Tìm theo tên khóa học, mô tả hoặc giảng viên..." aria-label="Tìm kiếm khóa học" />
        <button className="btn btn-primary" type="submit">Tìm kiếm</button>
      </form>

      <div className="discovery-layout">
        <aside className="discovery-sidebar">
          <div className="discovery-filter-heading"><strong>Bộ lọc</strong><button type="button" onClick={clearFilters}>Xóa tất cả</button></div>
          <label className="discovery-field">
            <span>Danh mục</span>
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
              {[{ value: "", label: "Tất cả mức giá" }, { value: "free", label: "Miễn phí" }, { value: "paid", label: "Có phí" }].map((item) => (
                <label key={item.value}><input type="radio" name="priceType" checked={filters.priceType === item.value} onChange={() => updateQuery({ priceType: item.value, page: 1 })} />{item.label}</label>
              ))}
            </div>
            <div className="discovery-price-range">
              <input type="number" min="0" value={filters.minPrice} onChange={(event) => updateQuery({ minPrice: event.target.value, page: 1 })} placeholder="Từ (₫)" aria-label="Giá tối thiểu" />
              <input type="number" min="0" value={filters.maxPrice} onChange={(event) => updateQuery({ maxPrice: event.target.value, page: 1 })} placeholder="Đến (₫)" aria-label="Giá tối đa" />
            </div>
          </div>
          <div className="discovery-field">
            <span>Chủ đề (Tag)</span>
            {filtersLoading ? <small className="discovery-muted">Đang tải tag...</small> : availableFilters.tags.length ? (
              <div className="discovery-tag-list">
                {availableFilters.tags.map((tag) => <label key={tag._id}><input type="checkbox" checked={selectedTags.includes(tag._id)} onChange={() => toggleTag(tag._id)} /> <span>{tag.name}</span></label>)}
              </div>
            ) : <small className="discovery-muted">Chưa có tag.</small>}
          </div>
        </aside>

        <section className="discovery-results">
          <div className="discovery-results-toolbar">
            <div><strong>Kết quả khóa học</strong><small>{pagination?.total ?? 0} khóa học phù hợp</small></div>
            <label className="discovery-sort"><span>Sắp xếp:</span>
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
          {loading ? (
            <div className="market-course-grid">{Array.from({ length: 6 }).map((_, index) => <div className="market-skeleton" key={index}><i /><span /><span /><b /></div>)}</div>
          ) : courses.length ? (
            <>
              <div className="market-course-grid">{courses.map((course) => <CourseCard key={course._id} course={course} />)}</div>
              <Pagination pagination={pagination} onChange={(page) => updateQuery({ page })} />
            </>
          ) : !error ? (
            <div className="discovery-empty"><span>⌕</span><strong>Không tìm thấy khóa học phù hợp</strong><p>Hãy thử thay đổi từ khóa hoặc điều chỉnh bộ lọc.</p><button className="btn" type="button" onClick={clearFilters}>Xóa bộ lọc</button></div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
