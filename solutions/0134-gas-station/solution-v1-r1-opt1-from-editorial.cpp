// class Solution {
// public:
//     int canCompleteCircuit(vector<int>& gas, vector<int>& cost) {
//         int length = static_cast<int>(gas.size());
//         int totalGas = 0, totalCost = 0;
//         for (int i = 0; i < length; ++i) {
//             totalGas += gas[i];
//             totalCost += cost[i];
//         }
//         if (totalCost > totalGas)
//             return -1;

//         int startIndex = 0;

//         while (startIndex < length) {
//             int remaining = gas[startIndex];

//             for (int step = 1; step <= length; ++step) {
//                 int preIdx = (startIndex + step - 1) % length;
//                 int currInx = (startIndex + step) % length;
//                 if (step < length)
//                     remaining -= cost[preIdx];
//                 else
//                     remaining -= cost[preIdx];

//                 if (remaining < 0) {
//                     startIndex = currInx;
//                     break;
//                 }

//                 if (step < length) 
//                     remaining += gas[currInx]; 
//             }
//             // if (!ok)
//             //     continue;
//             // if(startIndex == 0)
//             //     remaining -= cost[startIndex];
//             // else
//             //     remaining -= cost[(startIndex -1 + length) % length];
//             // if (!ok)
//             //     continue;
//             if (remaining >= 0)
//                 return startIndex;
//             // else startIndex++;
//         }
//         return -1;
//     }
// };

class Solution {
public:
    int canCompleteCircuit(vector<int>& gas, vector<int>& cost) {
        int n = static_cast<int>(gas.size());
        int totalDiff = 0;
        int minSum = 0;
        int start = 0;

        for (int i = 0; i < n; ++i) {
            totalDiff += gas[i] - cost[i];
            // 刚开完第 i 段路（到达 i + 1 号站前），如果累计净油量创了新低
            if (totalDiff < minSum) {
                minSum = totalDiff;
                start = (i + 1) % n;
            }
        }

        return totalDiff >= 0 ? start : -1;
    }
};