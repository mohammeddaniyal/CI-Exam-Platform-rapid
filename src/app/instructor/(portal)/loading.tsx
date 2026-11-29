export default function InstructorPortalLoading() {
  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-gray-200 space-y-2">
        <div className="h-7 w-56 bg-gray-200 rounded-md" />
        <div className="h-4 w-80 bg-gray-100 rounded" />
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="h-20 rounded-xl border border-gray-200 bg-white p-4" />
        <div className="h-20 rounded-xl border border-gray-200 bg-white p-4" />
        <div className="h-20 rounded-xl border border-gray-200 bg-white p-4" />
      </div>

      <div className="h-72 rounded-xl border border-gray-200 bg-white p-6" />
    </div>
  );
}
