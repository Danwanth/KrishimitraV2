export default function SchemeCards({ schemes }) {
  if (!schemes || schemes.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
        <h3 className="text-lg font-semibold text-gray-700">
          No schemes found
        </h3>

        <p className="text-sm text-gray-500 mt-1">
          Try changing your search, crop, or district.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {schemes.map((scheme) => (
        <div
          key={scheme.id}
          className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow"
        >
          {/* Header */}
          <div className="mb-3">
            <h3 className="text-lg font-semibold text-gray-800">
              {scheme.name}
            </h3>

            {scheme.department && (
              <p className="text-xs text-gray-500 mt-1">
                {scheme.department}
              </p>
            )}
          </div>

          {/* Description */}
          {scheme.description && (
            <p className="text-sm text-gray-600 leading-relaxed mb-4">
              {scheme.description}
            </p>
          )}

          {/* Basic information */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            {/* Crop */}
            {scheme.crops?.length > 0 && (
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500 mb-1">
                  Crop
                </p>

                <p className="text-sm font-medium text-gray-800">
                  {scheme.crops.join(", ")}
                </p>
              </div>
            )}

            {/* District */}
            {scheme.districts?.length > 0 && (
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500 mb-1">
                  District
                </p>

                <p className="text-sm font-medium text-gray-800">
                  {scheme.districts.join(", ")}
                </p>
              </div>
            )}
          </div>

          {/* Benefit */}
          {scheme.benefit && (
            <div className="mb-4">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                Benefit
              </p>

              <p className="text-sm font-semibold text-green-700">
                {scheme.benefit}
              </p>
            </div>
          )}

          {/* Eligibility */}
          {scheme.eligibility && (
            <div className="mb-4">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                Eligibility
              </p>

              <p className="text-sm text-gray-600 leading-relaxed">
                {scheme.eligibility}
              </p>
            </div>
          )}

          {/* Documents */}
          {scheme.documents?.length > 0 && (
            <div className="mb-4">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                Required Documents
              </p>

              <ul className="space-y-1">
                {scheme.documents.map((document, index) => (
                  <li
                    key={index}
                    className="text-sm text-gray-600 flex items-start gap-2"
                  >
                    <span className="text-gray-400">•</span>
                    <span>{document}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-3 pt-3 border-t border-gray-100">
            {scheme.application_url && (
              <a
                href={scheme.application_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center bg-green-700 hover:bg-green-800 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
              >
                Apply Now
              </a>
            )}

            {scheme.source_url && (
              <a
                href={scheme.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-medium px-4 py-2 rounded-lg transition-colors"
              >
                View Source
              </a>
            )}
          </div>

          {/* Verification */}
          {scheme.last_verified && (
            <p className="text-xs text-gray-400 mt-3">
              Last verified:{" "}
              {new Date(scheme.last_verified).toLocaleDateString("en-IN")}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}