/**
 * Definition of Interval:
 * class Interval {
 * public:
 *     int start, end;
 *     Interval(int start, int end) {
 *         this->start = start;
 *         this->end = end;
 *     }
 * }
 */

// class Solution {
//    public:
//     bool canAttendMeetings(vector<Interval>& intervals) {
//         sort(intervals.begin(), intervals.end(),
//              [](const Interval& a, const Interval& b) { return a.start < b.start; });
//         int preEnd = 0;
//         for (const auto& i : intervals) {
//             if (preEnd > i.start) return false;
//             preEnd = i.end;
//         }
//         return true;
//     }
// }; 

class Solution { 
public:
    bool canAttendMeetings(vector<Interval>& intervals) {
        std::sort(intervals.begin(), intervals.end(),
                  [](const Interval& a, const Interval& b) {
                      return a.start < b.start;
                  });

        for (size_t i = 1; i < intervals.size(); ++i) {
            if (intervals[i].start < intervals[i - 1].end) {
                return false;
            }
        }
        return true;
    }
};