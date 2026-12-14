import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, BookOpen, Filter, RotateCcw, Search, SlidersHorizontal, X, RefreshCw, Check } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { discoveryApi } from "../api/services";
import Alert from "../components/Alert";
import CourseCard from "../components/marketplace/CourseCard";
import Pagination from "../components/Pagination";
import "./DiscoveryPage.css";

const EMPTY_FILTERS = { categories: [], tags: [], instructors: [] };
const SORT_OPTIONS = ["newest", "oldest", "price_asc", "price_desc", "title_asc"];

const PRICE_OPTIONS = [
  { value: "", label: "Tất cả mức giá" },
  { value: "free", label: "Miễn phí" },
  { value: "paid", label: "Có phí" },
];

const normalizeText = (value = "") =>
  String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();

const validatePriceRange = (min, max) => {
  if (min !== "" && (!Number.isFinite(Number(min)) || Number(min) < 0)) {
    return "Giá thấp nhất không hợp lệ.";
  }

  if (max !== "" && (!Number.isFinite(Number(max)) || Number(max) < 0)) {
    return "Giá cao nhất không hợp lệ.";
  }

  if (min !== "" && max !== "" && Number(min) > Number(max)) {
    return "Giá thấp nhất không được lớn hơn giá cao nhất.";
  }

  return "";
};

export default function DiscoveryPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [availableFilters, setAvailableFilters] = useState(EMPTY_FILTERS);
  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState(null);

  const [loading, setLoading] = useState(true);
  const [filtersLoading, setFiltersLoading] = useState(true);
  const [filtersReady, setFiltersReady] = useState(false);

  const [error, setError] = useState("");
  const [filtersError, setFiltersError] = useState("");
  const [priceError, setPriceError] = useState("");

  const [filtersReload, setFiltersReload] = useState(0);
  const [coursesReload, setCoursesReload] = useState(0);

  const [keywordInput, setKeywordInput] = useState(searchParams.get("keyword") || "");
  const [tagSearch, setTagSearch] = useState("");
  const [minPriceInput, setMinPriceInput] = useState(searchParams.get("minPrice") || "");
  const [maxPriceInput, setMaxPriceInput] = useState(searchParams.get("maxPrice") || "");

  const queryString = searchParams.toString();

  // Đọc bộ lọc từ URL.
  const filters = useMemo(() => {
    const params = new URLSearchParams(queryString);
    const sortBy = params.get("sortBy") || "newest";
    const priceType = params.get("priceType") || "";

    return {
      keyword: params.get("keyword") || "",
      category: params.get("category") || "",
      instructor: params.get("instructor") || "",
      priceType: ["free", "paid"].includes(priceType) ? priceType : "",
      minPrice: params.get("minPrice") || "",
      maxPrice: params.get("maxPrice") || "",
      tags: [...new Set((params.get("tags") || "").split(",").filter(Boolean))].join(","),
      sortBy: SORT_OPTIONS.includes(sortBy) ? sortBy : "newest",
      page: Math.max(1, Number.parseInt(params.get("page"), 10) || 1),
      limit: 12,
    };
  }, [queryString]);

  const selectedTags = useMemo(() => filters.tags.split(",").filter(Boolean), [filters.tags]);

  const hasActiveFilters = Boolean(
    filters.keyword || filters.category || filters.instructor ||
    filters.priceType || filters.minPrice || filters.maxPrice ||
    filters.tags || filters.sortBy !== "newest" || filters.page !== 1
  );

  const hasPendingInputs = Boolean(
    keywordInput !== filters.keyword ||
    minPriceInput !== filters.minPrice ||
    maxPriceInput !== filters.maxPrice ||
    tagSearch
  );

  const priceChanged = minPriceInput !== filters.minPrice || maxPriceInput !== filters.maxPrice;

  const visibleTags = useMemo(() => {
    const keyword = normalizeText(tagSearch);

    if (!keyword) return availableFilters.tags;

    return availableFilters.tags.filter((tag) => normalizeText(tag.name).includes(keyword));
  }, [availableFilters.tags, tagSearch]);

  const selectedTagItems = useMemo(() =>
    availableFilters.tags.filter((tag) => selectedTags.includes(String(tag._id))),
    [availableFilters.tags, selectedTags]
  );

  // Đồng bộ ô tìm kiếm khi người dùng điều hướng Back/Forward.
  useEffect(() => {
    setKeywordInput(filters.keyword);
  }, [filters.keyword]);

  useEffect(() => {
    setMinPriceInput(filters.minPrice);
    setMaxPriceInput(filters.maxPrice);
    setPriceError("");
  }, [filters.minPrice, filters.maxPrice]);

  // Tải danh mục, Tag và giảng viên.
  useEffect(() => {
    let active = true;

    async function loadFilters() {
      setFiltersLoading(true);
      setFiltersReady(false);
      setFiltersError("");

      try {
        const response = await discoveryApi.filters();

        if (!active) return;

        const data = response.data || EMPTY_FILTERS;

        setAvailableFilters({
          categories: Array.isArray(data.categories) ? data.categories : [],
          tags: Array.isArray(data.tags) ? data.tags : [],
          instructors: Array.isArray(data.instructors) ? data.instructors : [],
        });

        setFiltersReady(true);
      } catch (err) {
        if (active) setFiltersError(getErrorMessage(err, "Không thể tải bộ lọc."));
      } finally {
        if (active) setFiltersLoading(false);
      }
    }

    loadFilters();

    return () => { active = false; };
  }, [filtersReload]);

  // Kiểm tra bộ lọc cũ trên URL.
  const invalidFilters = useMemo(() => {
    const updates = {};

    if (filtersReady) {
      const categoryIds = new Set(availableFilters.categories.map((item) => String(item._id)));
      const instructorIds = new Set(availableFilters.instructors.map((item) => String(item._id)));
      const tagIds = new Set(availableFilters.tags.map((item) => String(item._id)));

      if (filters.category && !categoryIds.has(filters.category)) {
        updates.category = "";
      }

      if (filters.instructor && !instructorIds.has(filters.instructor)) {
        updates.instructor = "";
      }

      const validTags = selectedTags.filter((id) => tagIds.has(id));

      if (validTags.length !== selectedTags.length) {
        updates.tags = validTags.join(",");
      }
    }

    // Không gửi khoảng giá không hợp lệ từ URL lên Backend.
    if (validatePriceRange(filters.minPrice, filters.maxPrice)) {
      updates.minPrice = "";
      updates.maxPrice = "";
    }

    // Khóa học miễn phí không cần khoảng giá.
    if (filters.priceType === "free" && (filters.minPrice || filters.maxPrice)) {
      updates.minPrice = "";
      updates.maxPrice = "";
    }

    return updates;
  }, [filtersReady, availableFilters, filters, selectedTags]);

  const needsCleanup = Object.keys(invalidFilters).length > 0;

  useEffect(() => {
    if (!needsCleanup) return;

    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);

      Object.entries(invalidFilters).forEach(([key, value]) => {
        if (value === "") next.delete(key);
        else next.set(key, String(value));
      });

      next.delete("page");

      return next;
    }, { replace: true });
  }, [invalidFilters, needsCleanup, setSearchParams]);

  // Tải danh sách khóa học.
  useEffect(() => {
    if (filtersLoading || needsCleanup) return;

    let active = true;

    async function loadCourses() {
      setLoading(true);
      setError("");
      setPagination(null);

      try {
        const response = await discoveryApi.list(filters);

        if (!active) return;

        const rows = Array.isArray(response.data) ? response.data : [];
        const nextPagination = response.pagination || null;
        const totalPages = Math.max(1, nextPagination?.totalPages || 1);

        // Tránh ở lại một trang không còn tồn tại.
        if (filters.page > totalPages) {
          setSearchParams((previous) => {
            const next = new URLSearchParams(previous);

            if (totalPages === 1) next.delete("page");
            else next.set("page", String(totalPages));

            return next;
          }, { replace: true });

          return;
        }

        setCourses(rows);
        setPagination(nextPagination);
      } catch (err) {
        if (!active) return;

        setCourses([]);
        setPagination(null);
        setError(getErrorMessage(err, "Không thể tải danh sách khóa học."));
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCourses();

    return () => { active = false; };
  }, [filters, filtersLoading, needsCleanup, coursesReload, setSearchParams]);

  // Cập nhật bộ lọc trên URL.
  const updateQuery = (updates) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);

      Object.entries(updates).forEach(([key, value]) => {
        if (
          value === "" || value === null || value === undefined ||
          (key === "page" && Number(value) === 1) ||
          (key === "sortBy" && value === "newest")
        ) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      });

      return next;
    });
  };

  const handleSearch = (event) => {
    event.preventDefault();
    updateQuery({ keyword: keywordInput.trim(), page: 1 });
  };

  const toggleTag = (tagId) => {
    const id = String(tagId);

    const next = selectedTags.includes(id)
      ? selectedTags.filter((value) => value !== id)
      : [...selectedTags, id];

    updateQuery({ tags: next.join(","), page: 1 });
  };

  const clearTags = () => {
    setTagSearch("");
    updateQuery({ tags: "", page: 1 });
  };

  const handlePriceType = (value) => {
    setPriceError("");

    if (value === "free") {
      setMinPriceInput("");
      setMaxPriceInput("");
      updateQuery({ priceType: value, minPrice: "", maxPrice: "", page: 1 });
      return;
    }

    updateQuery({ priceType: value, page: 1 });
  };

  const applyPriceRange = (event) => {
    event.preventDefault();

    if (filters.priceType === "free") return;

    const min = minPriceInput.trim();
    const max = maxPriceInput.trim();
    const validationError = validatePriceRange(min, max);

    if (validationError) {
      setPriceError(validationError);
      return;
    }

    setPriceError("");

    updateQuery({
      minPrice: min === "" ? "" : String(Number(min)),
      maxPrice: max === "" ? "" : String(Number(max)),
      page: 1,
    });
  };

  const clearPriceRange = () => {
    setMinPriceInput("");
    setMaxPriceInput("");
    setPriceError("");

    updateQuery({ minPrice: "", maxPrice: "", page: 1 });
  };

  const clearFilters = () => {
    setKeywordInput("");
    setTagSearch("");
    setMinPriceInput("");
    setMaxPriceInput("");
    setPriceError("");
    setSearchParams({});
  };

  const isLoading = loading || filtersLoading || needsCleanup;

  return (
    <div className="discovery-page">

      {/* HEADER */}
      <section className="discovery-heading">
        <div className="discovery-heading-copy">
          <span className="discovery-eyebrow">
            <BookOpen size={15} /> HỌC TẬP CÙNG CGNDEMY
          </span>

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

      {/* SEARCH */}
      <form className="discovery-search" onSubmit={handleSearch}>
        <Search size={21} />

        <input
          value={keywordInput}
          onChange={(event) => setKeywordInput(event.target.value)}
          placeholder="Bạn muốn học gì hôm nay?"
          aria-label="Tìm kiếm khóa học"
        />

        {keywordInput && (
          <button type="button" className="discovery-search-clear" aria-label="Xóa từ khóa" onClick={() => {
            setKeywordInput("");
            updateQuery({ keyword: "", page: 1 });
          }}>
            <X size={17} />
          </button>
        )}

        <button type="submit">
          Tìm khóa học <ArrowRight size={17} />
        </button>
      </form>

      <div className="discovery-layout">

        {/* FILTER SIDEBAR */}
        <aside className="discovery-sidebar">
          <div className="discovery-filter-heading">
            <strong><SlidersHorizontal size={19} /> Bộ lọc</strong>

            <button type="button" onClick={clearFilters} disabled={!hasActiveFilters && !hasPendingInputs}>
              <RotateCcw size={13} /> Đặt lại
            </button>
          </div>

          {filtersError && (
            <div className="discovery-filter-error">
              <Alert>{filtersError}</Alert>

              <button type="button" className="discovery-filter-retry" onClick={() => setFiltersReload((value) => value + 1)}>
                <RefreshCw size={14} /> Thử lại
              </button>
            </div>
          )}

          {/* CATEGORY */}
          <label className="discovery-field">
            <span>Danh mục khóa học</span>

            <select
              value={filters.category}
              disabled={filtersLoading || Boolean(filtersError)}
              onChange={(event) => updateQuery({ category: event.target.value, page: 1 })}
            >
              <option value="">{filtersLoading ? "Đang tải..." : "Tất cả danh mục"}</option>

              {availableFilters.categories.map((item) => (
                <option key={item._id} value={item._id}>{item.name}</option>
              ))}
            </select>
          </label>

          {/* INSTRUCTOR */}
          <label className="discovery-field">
            <span>Giảng viên</span>

            <select
              value={filters.instructor}
              disabled={filtersLoading || Boolean(filtersError)}
              onChange={(event) => updateQuery({ instructor: event.target.value, page: 1 })}
            >
              <option value="">{filtersLoading ? "Đang tải..." : "Tất cả giảng viên"}</option>

              {availableFilters.instructors.map((item) => (
                <option key={item._id} value={item._id}>{item.fullName}</option>
              ))}
            </select>
          </label>

          {/* PRICE TYPE */}
          <div className="discovery-field discovery-filter-section">
            <span>Học phí</span>

            <div className="discovery-radio-list">
              {PRICE_OPTIONS.map((item) => (
                <label key={item.value} className={filters.priceType === item.value ? "selected" : ""}>
                  <input
                    type="radio"
                    name="priceType"
                    checked={filters.priceType === item.value}
                    onChange={() => handlePriceType(item.value)}
                  />

                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* PRICE RANGE */}
          <form className="discovery-field" onSubmit={applyPriceRange} noValidate>
            <div className="discovery-field-heading">
              <strong>Khoảng giá (VNĐ)</strong>

              {(filters.minPrice || filters.maxPrice || minPriceInput || maxPriceInput) && (
                <button type="button" className="discovery-text-button" onClick={clearPriceRange}>Xóa</button>
              )}
            </div>

            <div className="discovery-price-range">
              <input
                type="number"
                min="0"
                value={minPriceInput}
                disabled={filters.priceType === "free"}
                onChange={(event) => {
                  setMinPriceInput(event.target.value);
                  setPriceError("");
                }}
                placeholder="Từ"
                aria-label="Giá thấp nhất"
              />

              <span>–</span>

              <input
                type="number"
                min="0"
                value={maxPriceInput}
                disabled={filters.priceType === "free"}
                onChange={(event) => {
                  setMaxPriceInput(event.target.value);
                  setPriceError("");
                }}
                placeholder="Đến"
                aria-label="Giá cao nhất"
              />
            </div>

            {priceError && <small className="discovery-price-error" role="alert">{priceError}</small>}

            {filters.priceType === "free" ? (
              <small className="discovery-muted">Đang lọc khóa học miễn phí.</small>
            ) : (
              <button type="submit" className="discovery-price-apply" disabled={!priceChanged}>
                <Check size={15} /> Áp dụng khoảng giá
              </button>
            )}
          </form>

          {/* TAGS */}
          <div className="discovery-field discovery-filter-section discovery-topic-field">
            <div className="discovery-field-heading">
              <strong>Chủ đề</strong>

              {selectedTags.length > 0 && (
                <span className="discovery-tag-count">Đã chọn {selectedTags.length}</span>
              )}
            </div>

            {filtersLoading ? (
              <small className="discovery-muted">Đang tải chủ đề...</small>
            ) : filtersError ? (
              <small className="discovery-muted">Không thể tải danh sách chủ đề.</small>
            ) : availableFilters.tags.length > 0 ? (
              <>
                <div className="discovery-tag-search">
                  <Search size={15} />

                  <input
                    value={tagSearch}
                    onChange={(event) => setTagSearch(event.target.value)}
                    placeholder="Tìm chủ đề..."
                    aria-label="Tìm kiếm chủ đề"
                  />

                  {tagSearch && (
                    <button type="button" title="Xóa từ khóa" aria-label="Xóa từ khóa chủ đề" onClick={() => setTagSearch("")}>
                      <X size={14} />
                    </button>
                  )}
                </div>

                {visibleTags.length > 0 ? (
                  <div className="discovery-tag-list">
                    {visibleTags.map((tag) => {
                      const checked = selectedTags.includes(String(tag._id));

                      return (
                        <label key={tag._id} className={checked ? "selected" : ""}>
                          <input type="checkbox" checked={checked} onChange={() => toggleTag(tag._id)} />
                          <span>{tag.name}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <small className="discovery-tag-empty">Không tìm thấy chủ đề phù hợp.</small>
                )}

                {selectedTagItems.length > 0 && (
                  <div className="discovery-selected-topics">
                    <div className="discovery-selected-heading">
                      <span>Chủ đề đã chọn</span>

                      <button type="button" className="discovery-text-button" onClick={clearTags}>Xóa tất cả</button>
                    </div>

                    <div className="discovery-selected-tags">
                      {selectedTagItems.map((tag) => (
                        <button key={tag._id} type="button" title={`Bỏ chọn ${tag.name}`} onClick={() => toggleTag(tag._id)}>
                          <span>{tag.name}</span>
                          <X size={13} />
                        </button>
                      ))}
                    </div>

                    {selectedTagItems.length > 1 && (
                      <small className="discovery-muted">Hiển thị khóa học chứa tất cả chủ đề đã chọn.</small>
                    )}
                  </div>
                )}
              </>
            ) : (
              <small className="discovery-muted">Chưa có chủ đề khóa học.</small>
            )}
          </div>
        </aside>

        {/* COURSE RESULTS */}
        <section className="discovery-results" aria-busy={isLoading}>

          <div className="discovery-results-toolbar">
            <div className="discovery-results-count">
              <span className="discovery-results-icon"><Filter size={19} /></span>

              <div>
                <strong>Danh sách khóa học</strong>

                <small aria-live="polite">
                  {isLoading
                    ? "Đang tìm khóa học..."
                    : error
                      ? "Không thể tải kết quả"
                      : `${pagination?.total ?? courses.length} khóa học phù hợp`}
                </small>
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

          {/* ACTIVE FILTERS */}
          {(filters.keyword || selectedTagItems.length > 0 || filters.category || filters.instructor || filters.priceType || filters.minPrice || filters.maxPrice) && (
            <div className="discovery-active-filters">
              <span className="discovery-active-label">Đang lọc:</span>

              {filters.keyword && (
                <button type="button" onClick={() => updateQuery({ keyword: "", page: 1 })}>
                  <span>“{filters.keyword}”</span><X size={13} />
                </button>
              )}

              {filters.category && (
                <button type="button" onClick={() => updateQuery({ category: "", page: 1 })}>
                  <span>{availableFilters.categories.find((item) => String(item._id) === filters.category)?.name || "Danh mục đã chọn"}</span>
                  <X size={13} />
                </button>
              )}

              {filters.instructor && (
                <button type="button" onClick={() => updateQuery({ instructor: "", page: 1 })}>
                  <span>{availableFilters.instructors.find((item) => String(item._id) === filters.instructor)?.fullName || "Giảng viên đã chọn"}</span>
                  <X size={13} />
                </button>
              )}

              {filters.priceType && (
                <button type="button" onClick={() => handlePriceType("")}>
                  <span>{filters.priceType === "free" ? "Miễn phí" : "Có phí"}</span>
                  <X size={13} />
                </button>
              )}

              {(filters.minPrice || filters.maxPrice) && (
                <button type="button" onClick={clearPriceRange}>
                  <span>
                    {filters.minPrice && filters.maxPrice
                      ? `${Number(filters.minPrice).toLocaleString("vi-VN")} – ${Number(filters.maxPrice).toLocaleString("vi-VN")} đ`
                      : filters.minPrice
                        ? `Từ ${Number(filters.minPrice).toLocaleString("vi-VN")} đ`
                        : `Đến ${Number(filters.maxPrice).toLocaleString("vi-VN")} đ`}
                  </span>
                  <X size={13} />
                </button>
              )}

              {selectedTagItems.map((tag) => (
                <button key={tag._id} type="button" onClick={() => toggleTag(tag._id)}>
                  <span>{tag.name}</span><X size={13} />
                </button>
              ))}

              <button type="button" className="discovery-clear-all" onClick={clearFilters}>Xóa tất cả</button>
            </div>
          )}

          {/* LOADING */}
          {isLoading ? (
            <div className="market-course-grid" role="status" aria-label="Đang tải khóa học">
              {Array.from({ length: 6 }).map((_, index) => (
                <div className="market-skeleton" key={index}><i /><span /><span /><b /></div>
              ))}
            </div>
          ) : error ? (
            <>
              <Alert>{error}</Alert>

              <div className="discovery-empty">
                <RefreshCw size={32} />
                <strong>Không thể tải khóa học</strong>
                <p>Vui lòng kiểm tra kết nối hoặc thử tải lại danh sách khóa học.</p>

                <button type="button" onClick={() => setCoursesReload((value) => value + 1)}>
                  <RefreshCw size={16} /> Thử lại
                </button>
              </div>
            </>
          ) : courses.length > 0 ? (
            <>
              <div className="market-course-grid">
                {courses.map((course) => <CourseCard key={course._id} course={course} />)}
              </div>

              <Pagination pagination={pagination} onChange={(page) => updateQuery({ page })} />
            </>
          ) : (
            <div className="discovery-empty">
              <Search size={35} />

              <strong>Chưa tìm thấy khóa học phù hợp</strong>
              <p>Hãy thử từ khóa hoặc bộ lọc khác để tìm khóa học bạn muốn.</p>

              {hasActiveFilters && (
                <button type="button" onClick={clearFilters}>
                  <RotateCcw size={16} /> Xóa bộ lọc
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}